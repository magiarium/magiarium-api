import { GetMembersRequest, GetMembersResult } from '@magiarium/structure';
import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { CustomError } from '../../common/custom-error';
import { convertLambdaResponse } from '../../common/response';
import { getMemberInfo } from '../../services/get-member-info';
import { ApiResponseBase } from '../../types/common';

type GetMembersResponse = ApiResponseBase<GetMembersResult>;

/**
 * メンバー取得ハンドラー
 *
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns メンバー取得結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const getMembersHandler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  let response: GetMembersResponse;
  try {
    const query = event.queryStringParameters as GetMembersRequest['query'];
    const prevAccessDateTime = query?.prevAccessDateTime;
    const getMemberInfoResponse = await getMemberInfo({
      prevAccessDateTime: prevAccessDateTime,
    });

    response = getMemberInfoResponse;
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
  return convertLambdaResponse<GetMembersResult>()(response);
};
