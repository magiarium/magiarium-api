import {
  CustomError,
  GetMemberMessageRequest,
  GetMemberMessageResult,
} from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { convertLambdaResponse } from '../../common/response';
import { getMemberMessage } from '../../services/get-member-message';
import { ApiResponseBase } from '../../types/common';

type GetMemberMessageResponse = ApiResponseBase<GetMemberMessageResult>;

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
export const getMemberMessageHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let response: GetMemberMessageResponse;

  try {
    // 1.パラメータチェック
    if (event.pathParameters === undefined) {
      throw new CustomError<GetMemberMessageResult>({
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
    const params = event.pathParameters as GetMemberMessageRequest['params'];
    const memberId = params.memberId;
    if (memberId === undefined) {
      throw new CustomError<GetMemberMessageResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: `不正なリクエスト`,
            details: [
              {
                field: 'event.pathParameters.memberId',
                errorType: 'VALIDATION_ERROR',
                issue: `メンバーIDは必須項目です。`,
              },
            ],
          },
        },
      });
    }
    const query =
      event.queryStringParameters as GetMemberMessageRequest['query'];
    if (query && 'prevAccessDateTime' in query) {
      const prevAccessDateTime = query.prevAccessDateTime;
      const limit = query.limit;
      response = await getMemberMessage({
        memberId: memberId,
        prevAccessDateTime: prevAccessDateTime,
        limit: limit,
      });
    } else {
      const lastEvaluatedKey = query.lastEvaluatedKey;
      const limit = query.limit;
      const orderBy = query.orderBy;
      response = await getMemberMessage({
        memberId: memberId,
        limit: limit,
        orderBy: orderBy,
        lastEvaluatedKey: lastEvaluatedKey,
      });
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
          },
        },
      };
    }
  }
  // 4.レスポンス作成
  return convertLambdaResponse<GetMemberMessageResult>()(response);
};
