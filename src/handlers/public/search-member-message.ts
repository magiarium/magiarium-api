import {
  decodeLastEvaluatedKey,
  MESSAGE_ORDER_BY_TYPE,
  SearchMemberMessageRequest,
  SearchMemberMessageResult,
} from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CustomError } from '../../common/custom-error';
import { convertLambdaResponse } from '../../common/response';
import { searchMemberMessage } from '../../services/search-member-message';
import { ApiResponseBase } from '../../types/common';

type SearchMemberMessageResponse = ApiResponseBase<SearchMemberMessageResult>;

/**
 * メンバーメッセージ取得ハンドラー
 *
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns メンバーメッセージ取得結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const searchMemberMessageHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let response: SearchMemberMessageResponse;

  try {
    // 1.パラメータチェック
    if (event.pathParameters === undefined) {
      throw new CustomError<SearchMemberMessageResult>({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '内部エラーが発生しました。',
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'getMemberMessageHandler',
                issue: 'パスパラメータが取得できませんでした。',
              },
            ],
          },
        },
      });
    }
    const params = event.pathParameters as SearchMemberMessageRequest['params'];
    const memberId = params.memberId;
    if (memberId === undefined) {
      throw new CustomError<SearchMemberMessageResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: `不正なリクエスト`,
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'getMemberMessageHandler',
                issue: `メンバーIDは必須項目です。`,
              },
            ],
          },
        },
      });
    }
    const query =
      event.queryStringParameters as SearchMemberMessageRequest['query'];
    if (!query) {
      response = await searchMemberMessage({
        memberId: memberId,
      });
    } else {
      // クエリが存在する場合、各値のバリデーションも実施
      if (query.limit && Number(query.limit) > 100) {
        throw new CustomError<SearchMemberMessageResult>({
          statusCode: 400,
          body: {
            success: false,
            error: {
              message: `不正なリクエスト`,
              type: 'PARAMETER_ERROR',
              details: [
                {
                  field: 'getMemberMessageHandler',
                  issue: `limitの最大値は100件です。`,
                },
              ],
            },
          },
        });
      }
      if (query.orderBy && !MESSAGE_ORDER_BY_TYPE.includes(query.orderBy)) {
        throw new CustomError<SearchMemberMessageResult>({
          statusCode: 400,
          body: {
            success: false,
            error: {
              message: `不正なリクエスト`,
              type: 'PARAMETER_ERROR',
              details: [
                {
                  field: 'getMemberMessageHandler',
                  issue: `orderByは[${MESSAGE_ORDER_BY_TYPE.join(',')}]のいずれかにしてください。actual=[${query.orderBy}]`,
                },
              ],
            },
          },
        });
      }

      if ('prevAccessDateTime' in query) {
        const prevAccessDateTime = query.prevAccessDateTime;
        response = await searchMemberMessage({
          memberId: memberId,
          prevAccessDateTime: prevAccessDateTime,
          orderBy: query?.orderBy,
          limit: query?.limit,
        });
      } else {
        const lastEvaluatedKey = query.lastEvaluatedKey
          ? decodeLastEvaluatedKey(query.lastEvaluatedKey)
          : undefined;
        response = await searchMemberMessage({
          memberId: memberId,
          limit: query?.limit,
          orderBy: query?.orderBy,
          lastEvaluatedKey: lastEvaluatedKey,
        });
      }
    }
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
            type: 'SYSTEM_ERROR',
          },
        },
      };
    }
  }
  // 4.レスポンス作成
  return convertLambdaResponse<SearchMemberMessageResult>()(response);
};
