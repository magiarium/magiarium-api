import {
  CustomError,
  Message,
  PostMemberMessageRequest,
  PostMemberMessageResult,
  PutMemberProfileResult,
} from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { convertLambdaResponse } from '../../common/response';
import { postMemberMessage } from '../../services/post-member-message';
import { ApiResponseBase } from '../../types/common';

type PostMemberMessageResponse = ApiResponseBase<PostMemberMessageResult>;

/**
 * メンバーメッセージ投稿ハンドラー
 *
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns メンバーメッセージ投稿結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 500: システムエラー
 */
export const postMemberMessageHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let response: PostMemberMessageResponse;
  try {
    // 1.パラメータチェック
    const params = event.pathParameters as PostMemberMessageRequest['params'];
    if (params === undefined) {
      throw new CustomError<PostMemberMessageResult>({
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
    const memberId = params.memberId;
    if (!memberId) {
      throw new CustomError<PostMemberMessageResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            details: [
              {
                field: `event.pathParameters.memberId`,
                errorType: 'VALIDATION_ERROR',
                issue: `メンバーIDは必須です。memberId=[${memberId}].`,
              },
            ],
          },
        },
      });
    }
    const body = event.body;
    if (!body) {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            details: [
              {
                field: `event.body`,
                errorType: 'VALIDATION_ERROR',
                issue: `リクエストボディは必須です。`,
              },
            ],
          },
        },
      });
    }
    let message: Message;
    try {
      message = JSON.parse(body);
    } catch {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            details: [
              {
                field: `event.body`,
                errorType: 'VALIDATION_ERROR',
                issue: `リクエストボディのJSONパースに失敗しました。`,
              },
            ],
          },
        },
      });
    }
    response = await postMemberMessage({
      memberId: memberId,
      message: message,
    });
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

  return convertLambdaResponse<PostMemberMessageResult>()(response);
};
