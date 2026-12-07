import {
  ApiResultBase,
  DateTimeString,
  LastEvaluatedKey,
  MemberId,
  MemberMessage,
  MessageOrderByType,
} from '@magiarium/structure';
import {
  getMemberMessageEntities,
  getMemberMessageEntitiesByPrevAccessDateTime,
} from '../libs/db/get-member-message-entities';
import { ApiResponseBase } from '../types/common';

type GetMemberMessageResult = ApiResultBase<MemberMessage[]>;
type GetMemberInfoResponse = ApiResponseBase<GetMemberMessageResult>;

/**
 * メンバーメッセージ取得処理
 *
 * @param params.memberId メンバーID
 * @param params.limit メッセージ取得上限数
 * @param params.orderBy 並び順
 * @param params.lastEvaluatedKey 前回検索時の最後のキー
 * @param params.prevAccessDateTime 前回アクセスした日時
 * @returns メンバーメッセージ取得結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const getMemberMessage = async ({
  memberId,
  limit = 10,
  orderBy = 'post_at_asc',
  lastEvaluatedKey,
  prevAccessDateTime,
}: {
  memberId: MemberId;
  limit?: number;
  orderBy?: MessageOrderByType;
  lastEvaluatedKey?: LastEvaluatedKey;
  prevAccessDateTime?: DateTimeString;
}): Promise<GetMemberInfoResponse> => {
  try {
    const getMemberMessageEntitiesResponse = prevAccessDateTime
      ? await getMemberMessageEntitiesByPrevAccessDateTime({
          memberId,
          limit,
          prevAccessDateTime,
        })
      : await getMemberMessageEntities({
          memberId,
          limit,
          orderBy,
          lastEvaluatedKey,
        });

    if (!getMemberMessageEntitiesResponse.body.success) {
      return {
        statusCode: getMemberMessageEntitiesResponse.statusCode,
        body: getMemberMessageEntitiesResponse.body,
      };
    }

    const memberMessages: MemberMessage[] =
      getMemberMessageEntitiesResponse.body.results.map((entity) => ({
        memberId: entity.memberId,
        messageId: entity.messageId,
        content: entity.content,
        postAt: entity.postAt,
      }));

    if (memberMessages.length === 0) {
      return {
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'メンバーメッセージの取得に失敗しました。',
            details: [
              {
                field: 'getMemberMessage',
                errorType: 'NOT_FOUND',
                issue: `対象メンバーのメッセージが見つかりません。memberId=[${memberId}], orderBy=[${orderBy}], limit=[${limit}], lastEvaluatedKey=[${JSON.stringify(lastEvaluatedKey)}]`,
              },
            ],
          },
        },
      };
    }
    return {
      statusCode: 200,
      body: {
        success: true,
        results: memberMessages,
      },
    };
  } catch {
    return {
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: 'メンバーメッセージの取得に失敗しました。',
          details: [
            {
              field: 'getMemberMessage',
              errorType: 'SYSTEM_ERROR',
              issue: `予期せぬエラー`,
            },
          ],
        },
      },
    };
  }
};
