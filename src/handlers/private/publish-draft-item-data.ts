import {
  extractItemResources,
  getNowDateTimeString,
  ITEM_ID_PATTERN,
  ITEM_TYPE,
  ItemData,
  PublishDraftItemDataRequest,
  PublishDraftItemDataResult,
  SaveDraftItemDataResult,
  validateItemData,
} from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CustomError } from '../../common/custom-error';
import { convertLambdaResponse } from '../../common/response';
import { convertItemMetadataFromEntity } from '../../libs/convert-item-metadata-entity';
import { getItemMetadataEntity } from '../../libs/db/get-item-metadata-entity';
import { getItemContent } from '../../services/get-item-content';
import { publishItemData } from '../../services/publish-item-data';
import { validateResources } from '../../services/validate-resources';
import { ApiResponseBase } from '../../types/common';

type PublishDraftItemDataResponse = ApiResponseBase<PublishDraftItemDataResult>;

/**
 * 下書きアイテムデータ公開処理
 *
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns 下書きアイテムデータ公開処理結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 500: 予期せぬエラー
 */
export const publishDraftItemDataHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let response: PublishDraftItemDataResponse;

  try {
    // 1．パラメータチェック
    if (event.pathParameters === undefined) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '内部エラーが発生しました。',
            details: [
              {
                field: 'event.pathParameters',
                errorType: 'SYSTEM_ERROR',
                issue: 'パスパラメータが取得できませんでした。',
              },
            ],
          },
        },
      });
    }
    const params =
      event.pathParameters as PublishDraftItemDataRequest['params'];
    const itemId = params?.itemId;
    if (!itemId || !ITEM_ID_PATTERN.test(itemId)) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            details: [
              {
                field: `event.pathParameters.itemId`,
                errorType: 'VALIDATION_ERROR',
                issue: `アイテムIDの形式が不正です。itemId=[${itemId}].`,
              },
            ],
          },
        },
      });
    }
    const itemType = params?.itemType;
    if (!ITEM_TYPE.includes(itemType)) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            details: [
              {
                field: `event.pathParameters.itemId`,
                errorType: 'VALIDATION_ERROR',
                issue: `不正なアイテム種別が指定されました。expected=[${ITEM_TYPE.join(',')}], actual=[${itemType}].`,
              },
            ],
          },
        },
      });
    }

    // 2．公開対象の下書きデータを取得
    // 2.1 下書きメタデータ取得
    const getDraftItemMetadataEntityResponse = await getItemMetadataEntity({
      itemType: itemType,
      itemState: 'draft',
      itemId: itemId,
    });
    if (!getDraftItemMetadataEntityResponse.body.success) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: getDraftItemMetadataEntityResponse.statusCode,
        body: getDraftItemMetadataEntityResponse.body,
      });
    }

    // 2.2 下書きコンテンツデータ取得
    const getItemContentReponse = await getItemContent({
      itemId,
      itemState: 'draft',
      itemType,
    });
    if (!getItemContentReponse.body.success) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: getItemContentReponse.statusCode,
        body: getItemContentReponse.body,
      });
    }
    const itemContent = getItemContentReponse.body.results;

    // 2.3 下書きデータを作成
    const draftItemData = {
      ...convertItemMetadataFromEntity(
        getDraftItemMetadataEntityResponse.body.results
      ),
      content: itemContent,
    };
    // 2.5 下書きデータの構造チェック
    const nowDateTimeString = getNowDateTimeString();
    const validateDraftItemDataResult = validateItemData({
      ...draftItemData,
      publishedAt: nowDateTimeString, // 初回登録時にpublishedAtは存在しないので自前で設定
    });
    if (!validateDraftItemDataResult.success) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: 400,
        body: validateDraftItemDataResult,
      });
    }

    // 3.下書きデータのリソースファイル一覧を取得
    const extractedResources = extractItemResources({
      ...getDraftItemMetadataEntityResponse.body.results,
      content: itemContent,
    });

    // 3.5 リソースデータの存在チェック
    const validateResourcesResponse =
      await validateResources(extractedResources);
    if (validateResourcesResponse.statusCode !== 200) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: validateResourcesResponse.statusCode,
        body: validateResourcesResponse.body,
      });
    }

    // 4. 公開済みデータ取得（初回登録の場合は存在しない）
    const getPublicItemMetadataEntityResponse = await getItemMetadataEntity({
      itemId,
      itemState: 'public',
      itemType,
    });
    // 404エラーの場合は初回登録扱いとして、エラーなし
    if (
      !getPublicItemMetadataEntityResponse.body.success &&
      getPublicItemMetadataEntityResponse.statusCode !== 404
    ) {
      throw new CustomError<SaveDraftItemDataResult>({
        statusCode: getPublicItemMetadataEntityResponse.statusCode,
        body: getPublicItemMetadataEntityResponse.body,
      });
    }

    // 5. 下書きデータ + 公開済みデータ（あれば）から、公開対象データを作成
    const toPublishItemData: ItemData = {
      ...draftItemData,
      viewCount: getPublicItemMetadataEntityResponse.body.success
        ? getPublicItemMetadataEntityResponse.body.results?.viewCount
        : draftItemData.viewCount,
      publishedAt: getPublicItemMetadataEntityResponse.body.success
        ? getPublicItemMetadataEntityResponse.body.results.publishedAt
        : nowDateTimeString,
      updatedAt: nowDateTimeString,
      itemState: 'public',
    };

    // 6. 実際にデータを公開する。
    const publishDraftItemDataResponse = await publishItemData({
      toPublishItemData: toPublishItemData,
      draftItemDataResources: extractedResources,
    });
    response = publishDraftItemDataResponse;
  } catch (error) {
    if (error instanceof CustomError) {
      response = error;
    } else {
      response = {
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '予期せぬエラー',
          },
        },
      };
    }
  }
  return convertLambdaResponse<PublishDraftItemDataResult>()(response);
};
