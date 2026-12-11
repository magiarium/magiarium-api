import {
  GetPublicItemMetadataListRequest,
  GetPublicItemMetadataListResult,
  ITEM_TYPE,
  ItemId,
} from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CustomError } from '../../common/custom-error';
import { convertLambdaResponse } from '../../common/response';
import { convertItemMetadataFromEntity } from '../../libs/convert-item-metadata-entity';
import { getItemMetadataEntities } from '../../libs/db/get-item-metadata-entities';
import { ApiResponseBase } from '../../types/common';

type GetPublicItemMetadataListResponse =
  ApiResponseBase<GetPublicItemMetadataListResult>;

/**
 * 公開済みアイテムメタデータ一覧取得処理
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns アイテムメタデータ検索結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const getPublicItemMetadataListHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let result: GetPublicItemMetadataListResponse;

  try {
    // 1.パラメータチェック
    if (event.pathParameters === undefined) {
      throw new CustomError<GetPublicItemMetadataListResult>({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '内部エラーが発生しました。',
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'getPublicItemMetadataListHandler',
                issue: 'パスパラメータが取得できませんでした。',
              },
            ],
          },
        },
      });
    }

    const params =
      event.pathParameters as GetPublicItemMetadataListRequest['params'];
    const itemType = params.itemType;
    if (!itemType || !ITEM_TYPE.includes(itemType)) {
      throw new CustomError<GetPublicItemMetadataListResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: `不正なリクエスト`,
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'getPublicItemMetadataListHandler',
                issue: `不正なアイテム種別が指定されました。expected=[${ITEM_TYPE.join(',')}], actual=[${itemType}].`,
              },
            ],
          },
        },
      });
    }

    const query =
      event.queryStringParameters as GetPublicItemMetadataListRequest['query'];
    const itemIds: ItemId[] = query.itemIds?.split(',') as ItemId[];
    if (itemIds.length === 0 || itemIds.length > 100) {
      throw new CustomError<GetPublicItemMetadataListResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'getPublicItemMetadataListHandler',
                issue: `アイテムIDの指定は1件以上～100件以下にしてください。：現在のリクエスト件数=[${itemIds.length}].`,
              },
            ],
          },
        },
      });
    }

    // 2.検索
    const getItemMetadataEntitiesResponse = await getItemMetadataEntities({
      itemIds,
      itemType,
    });
    if (!getItemMetadataEntitiesResponse.body.success) {
      throw new CustomError<GetPublicItemMetadataListResult>(
        getItemMetadataEntitiesResponse
      );
    }
    // 3.Entity → メタデータに変換
    const results = getItemMetadataEntitiesResponse.body.data.results.map(
      (targetEntity) => convertItemMetadataFromEntity(targetEntity)
    );

    result = {
      statusCode: 200,
      body: {
        success: true,
        data: {
          results,
          failures: getItemMetadataEntitiesResponse.body.data.failures,
        },
      },
    };
  } catch (error) {
    if (error instanceof CustomError) {
      result = error;
    } else {
      result = {
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '予期せぬエラー',
            type: 'SYSTEM_ERROR',
          },
        },
      };
    }
  }

  return convertLambdaResponse<GetPublicItemMetadataListResult>()(result);
};
