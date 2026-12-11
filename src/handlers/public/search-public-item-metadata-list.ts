import {
  decodeLastEvaluatedKey,
  ITEM_TYPE,
  SearchPublicItemMetadataListRequest,
  SearchPublicItemMetadataListResult,
} from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CustomError } from '../../common/custom-error';
import { convertLambdaResponse } from '../../common/response';
import { convertItemMetadataFromEntity } from '../../libs/convert-item-metadata-entity';
import { searchPublicItemMetadataEntities } from '../../libs/db/search-public-item-metadata-entities';
import { ApiResponseBase } from '../../types/common';

type SearchPublicItemMetadataListResponse =
  ApiResponseBase<SearchPublicItemMetadataListResult>;

/**
 * 公開済みアイテムメタデータ検索取得処理
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns アイテムメタデータ検索結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const searchPublicItemMetadataListHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let result: SearchPublicItemMetadataListResponse;

  try {
    // 1.パラメータチェック
    if (event.pathParameters === undefined) {
      throw new CustomError<SearchPublicItemMetadataListResult>({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '内部エラーが発生しました。',
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'searchPublicItemMetadataListHandler',
                issue: 'パスパラメータが取得できませんでした。',
              },
            ],
          },
        },
      });
    }
    const params =
      event.pathParameters as SearchPublicItemMetadataListRequest['params'];
    const itemType = params?.itemType;
    if (!ITEM_TYPE.includes(itemType)) {
      throw new CustomError<SearchPublicItemMetadataListResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: `不正なリクエスト`,
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'searchPublicItemMetadataListHandler',
                issue: `不正なアイテム種別が指定されました。expected=[${ITEM_TYPE.join(',')}], actual=[${itemType}].`,
              },
            ],
          },
        },
      });
    }

    // 検索処理
    const query =
      event.queryStringParameters as SearchPublicItemMetadataListRequest['query'];
    const lastEvaluatedKey = query.lastEvaluatedKey
      ? decodeLastEvaluatedKey(query.lastEvaluatedKey)
      : undefined;
    const searchItemMetadataEntitiesResponse =
      await searchPublicItemMetadataEntities({
        itemType,
        orderBy: query?.orderBy,
        limit: event.queryStringParameters?.limit,
        lastEvaluatedKey: lastEvaluatedKey,
      });
    if (!searchItemMetadataEntitiesResponse.body.success) {
      throw new CustomError<SearchPublicItemMetadataListResult>({
        statusCode: searchItemMetadataEntitiesResponse.statusCode,
        body: searchItemMetadataEntitiesResponse.body,
      });
    }

    // EntityをAPIレスポンス型に変換
    const metadataList =
      searchItemMetadataEntitiesResponse.body.data.results.map((targetEntity) =>
        convertItemMetadataFromEntity(targetEntity)
      );
    result = {
      statusCode: 200,
      body: {
        success: true,
        data: {
          results: metadataList,
          lastEvaluatedKey:
            searchItemMetadataEntitiesResponse.body.data.lastEvaluatedKey ??
            null,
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

  return convertLambdaResponse<SearchPublicItemMetadataListResult>()(result);
};
