import {
  ApiResultBase,
  ErrorDetail,
  ItemData,
  ItemType,
  restoreResources,
  validateItemData,
} from '@magiarium/structure';
import { ExtractedResource } from '@magiarium/structure/dist/libs/extractor/type';
import { CustomError } from '../common/custom-error';
import { copyS3Object } from '../libs/s3/copy-s3-object';
import { deleteS3Object } from '../libs/s3/delete-s3-object';
import { listS3Object } from '../libs/s3/list-s3-object';
import { putS3Object } from '../libs/s3/put-s3-object';
import { ApiResponseBase } from '../types/common';
import { deleteDraftItemData } from './delete-draft-item-data';
import { publishItemMetadata } from './publish-item-metadata';

type PublishItemDataResult = ApiResultBase<ErrorDetail[]>;

type PublishItemDataResponse = ApiResponseBase<PublishItemDataResult>;

/**
 * アイテムデータ公開処理
 * @param params.draftItemData 下書きアイテムメタデータEntity
 * @param params.draftItemDataResources 下書きアイテムデータリソース一覧
 * @returns 下書きアイテムデータ公開処理結果
 *
 * @remarks
 * - 200: 処理成功
 * - 500: システムエラー
 */
export const publishItemData = async <T extends ItemType = ItemType>({
  toPublishItemData,
  draftItemDataResources,
}: {
  toPublishItemData: ItemData<T>;
  draftItemDataResources: ExtractedResource[];
}): Promise<PublishItemDataResponse> => {
  try {
    // 1.リソースデータ公開
    const publishResourceSet = new Set<string>(); // ※後続の不要ファイル除外用
    const uploadedResources: ExtractedResource[] = [];
    try {
      await Promise.all(
        draftItemDataResources.map(async (targetResource) => {
          const fromPath = targetResource.resourcePath;
          const toPath = fromPath.replace('/draft/', '/public/');

          const targetResourceCopyResponse = await copyS3Object({
            fromPath: fromPath,
            toPath: toPath,
          });
          if (!targetResourceCopyResponse.body.success) {
            throw new CustomError<PublishItemDataResult>({
              statusCode: targetResourceCopyResponse.statusCode,
              body: targetResourceCopyResponse.body,
            });
          }
          publishResourceSet.add(toPath);
          // パス更新
          uploadedResources.push({
            fromField: targetResource.fromField,
            resourcePath: toPath,
          });
        })
      );
    } catch (error) {
      if (error instanceof CustomError) {
        return error;
      }
      return new CustomError({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '予期せぬエラー',
            type: 'SYSTEM_ERROR',
          },
        },
      });
    }

    // 2. 公開アイテムデータのリソースURLを合わせて置換
    const itemData = <ItemData>(
      restoreResources(toPublishItemData, uploadedResources)
    );

    // 3. 置換後のデータが問題ないかチェック
    const validateResult = validateItemData(itemData);
    if (!validateResult.success) {
      return new CustomError({
        statusCode: 400,
        body: validateResult,
      });
    }

    // 4.1. コンテンツ公開
    const { itemId, itemType } = toPublishItemData;
    const { content, ...metadata } = itemData;
    const publishContentResponse = await putS3Object({
      path: `items/${itemType}/${itemId}/public/content.json`,
      body: JSON.stringify(content),
    });
    if (!publishContentResponse.body.success) {
      return new CustomError({
        statusCode: publishContentResponse.statusCode,
        body: publishContentResponse.body,
      });
    }

    // 4.2. メタデータ公開
    const putPublicItemMetadataResponse = await publishItemMetadata(metadata);
    if (!putPublicItemMetadataResponse.body.success) {
      return new CustomError({
        statusCode: putPublicItemMetadataResponse.statusCode,
        body: putPublicItemMetadataResponse.body,
      });
    }

    // 5. 後片付け
    // 5.1. リソースチェック & 不要データの削除
    const failures: ErrorDetail[] = [];
    const listS3ObjectResponse = await listS3Object(
      `items/${itemType}/${itemId}/public/resources`
    );
    if (!listS3ObjectResponse.body.success) {
      return new CustomError({
        statusCode: listS3ObjectResponse.statusCode,
        body: listS3ObjectResponse.body,
      });
    } else {
      await Promise.all(
        listS3ObjectResponse.body.data.map(async (path) => {
          if (!publishResourceSet.delete(path)) {
            // 既存更新時の不要データであれば削除
            const result = await deleteS3Object(path);
            if (!result.body.success && result.body.error.details) {
              failures.push(...result.body.error.details);
            }
          }
        })
      );
      if (publishResourceSet.size !== 0) {
        // TODO: 本来必要なファイルが不足している場合はエラーログを出しているが、ロールバック処理実装後は不要になるためここは削除
        failures.push({
          field: '',
          issue: `一部リソースの公開に失敗しています。publishResourceSet=[${JSON.stringify([...publishResourceSet])}].`,
        });
      }
    }

    // 5.2. 下書きデータ削除
    const deleteDraftItemDataResponse = await deleteDraftItemData({
      itemId,
      itemType,
    });
    if (!deleteDraftItemDataResponse.body.success) {
      failures.push(...(deleteDraftItemDataResponse.body.error.details ?? []));
    }

    // TODO: ここで最終チェック & 検証に失敗した場合にロールバックした方が安全（ブルーグリーン方式 or パブリッシュデータのdraft化で対応予定）

    // 6. 完了レスポンス
    // 下書きデータ削除は失敗しても無害なので、エラーにしない
    return {
      statusCode: 200,
      body: {
        success: true,
        data: failures,
      },
    };
  } catch {
    return new CustomError({
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: '予期せぬエラー',
          type: 'SYSTEM_ERROR',
        },
      },
    });
  }
};
