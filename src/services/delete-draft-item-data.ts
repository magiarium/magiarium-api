import { DeleteCommand } from '@aws-sdk/lib-dynamodb';
import {
  ApiResultBase,
  ErrorDetail,
  ItemId,
  ItemType,
} from '@magiarium/structure';
import { CustomError } from '../common/custom-error';
import { MAGIARIUM_TABLE_NAME } from '../constants';
import { dynamoDBDocumentClient } from '../libs/db/client';
import { deleteS3Object } from '../libs/s3/delete-s3-object';
import { listS3Object } from '../libs/s3/list-s3-object';
import { ApiResponseBase } from '../types/common';

type DeleteItemDataResult = ApiResultBase<undefined>;

type DeleteItemDataResponse = ApiResponseBase<DeleteItemDataResult>;

/**
 * 下書きデータ削除処理
 * ※公開済みデータの削除は設計的に許可しない。（必要になれば論理削除で実装すること）
 *
 * @param params.itemId アイテムID
 * @param params.itemType アイテム種別
 * @returns 下書きデータ削除処理結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 対象オブジェクトが存在しないエラー
 * - 500: 予期せぬエラー
 */
export const deleteDraftItemData = async ({
  itemId,
  itemType,
}: {
  itemId: ItemId;
  itemType: ItemType;
}): Promise<DeleteItemDataResponse> => {
  const failures: ErrorDetail[] = [];
  // メタデータ削除
  try {
    await dynamoDBDocumentClient.send(
      new DeleteCommand({
        TableName: MAGIARIUM_TABLE_NAME,
        Key: {
          pk: `ITEM#${itemId}#${itemType}`,
          sk: `METADATA#DRAFT`,
        },
      })
    );
  } catch {
    failures.push({
      field: 'deleteDraftItemData',
      issue: '下書きメタデータの削除に失敗しました。',
    });
  }

  // コンテンツ&リソース削除
  const listS3ObjectResponse = await listS3Object(
    `items/${itemType}/${itemId}/draft/`
  );
  if (!listS3ObjectResponse.body.success) {
    failures.push({
      field: 'deleteDraftItemData',
      issue: `削除用下書きファイルの一覧取得に失敗しました。path=[items/${itemType}/${itemId}/draft/].`,
    });
  } else {
    await Promise.all(
      listS3ObjectResponse.body.data.map(async (path) => {
        const result = await deleteS3Object(path);

        if (!result.body.success && result.body.error.details) {
          failures.push(...result.body.error.details);
        }
      })
    );
  }
  // 失敗
  if (failures.length !== 0) {
    return new CustomError({
      statusCode: 500,
      body: {
        success: false,
        error: {
          message:
            '削除処理に失敗しました。一部ゴミデータが残っている場合は手動で削除してください。',
          type: 'SYSTEM_ERROR',
          details: failures,
        },
      },
    });
  }
  return {
    statusCode: 200,
    body: {
      success: true,
      data: undefined,
    },
  };
};
