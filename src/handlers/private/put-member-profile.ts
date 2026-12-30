import {
  MemberProfile,
  PutMemberProfileRequest,
  PutMemberProfileResult,
} from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CustomError } from '../../common/custom-error';
import { convertLambdaResponse } from '../../common/response';
import { putMemberProfile } from '../../services/put-member-profile';
import { ApiResponseBase } from '../../types/common';

type PutMemberProfileResponse = ApiResponseBase<PutMemberProfileResult>;

/**
 * メンバー登録処理ハンドラー
 *
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns メンバー登録処理結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 500: システムエラー
 */
export const putMemberProfileHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let response: PutMemberProfileResponse;
  try {
    // 1.パラメータチェック
    const params = event.pathParameters as PutMemberProfileRequest['params'];
    if (params === undefined) {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: '内部エラーが発生しました。',
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: 'event.pathParameters',
                issue: 'パスパラメータが取得できませんでした。',
              },
            ],
          },
        },
      });
    }
    const memberId = params.memberId;
    if (!memberId) {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: `event.pathParameters.memberId`,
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
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: `event.body`,
                issue: `リクエストボディは必須です。`,
              },
            ],
          },
        },
      });
    }
    let memberProfile: MemberProfile;
    try {
      memberProfile = { memberId: memberId, ...JSON.parse(body) };
    } catch {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '不正なリクエスト',
            type: 'PARAMETER_ERROR',
            details: [
              {
                field: `event.body`,
                issue: `リクエストボディのJSONパースに失敗しました。`,
              },
            ],
          },
        },
      });
    }
    response = await putMemberProfile(memberProfile);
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

  return convertLambdaResponse<PutMemberProfileResult>()(response);
};
