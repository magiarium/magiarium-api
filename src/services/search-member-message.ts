import {
  DateTimeString,
  LastEvaluatedKey,
  MemberId,
  MemberMessage,
  MessageOrderByType,
  SearchMemberMessageResult,
} from '@magiarium/structure';
import { CustomError } from '../common/custom-error';
import {
  searchMemberMessageEntities,
  searchMemberMessageEntitiesByPrevAccessDateTime,
} from '../libs/db/search-member-message-entities';
import { ApiResponseBase } from '../types/common';

type SearchMemberMessageResponse = ApiResponseBase<SearchMemberMessageResult>;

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
export const searchMemberMessage = async ({
  memberId,
  limit = 10,
  orderBy = 'post_at_asc',
  lastEvaluatedKey,
  prevAccessDateTime,
}: {
  memberId: MemberId;
  limit?: number | string;
  orderBy?: MessageOrderByType;
  lastEvaluatedKey?: LastEvaluatedKey;
  prevAccessDateTime?: DateTimeString;
}): Promise<SearchMemberMessageResponse> => {
  try {
    const searchMemberMessageEntitiesResponse = prevAccessDateTime
      ? await searchMemberMessageEntitiesByPrevAccessDateTime({
          memberId,
          limit,
          orderBy,
          prevAccessDateTime,
        })
      : await searchMemberMessageEntities({
          memberId,
          limit,
          orderBy,
          lastEvaluatedKey,
        });

    if (!searchMemberMessageEntitiesResponse.body.success) {
      return new CustomError({
        statusCode: searchMemberMessageEntitiesResponse.statusCode,
        body: searchMemberMessageEntitiesResponse.body,
      });
    }

    const memberMessages: MemberMessage[] =
      searchMemberMessageEntitiesResponse.body.data.results.map((entity) => ({
        memberId: entity.memberId,
        messageId: entity.messageId,
        content: entity.content,
        postAt: entity.postAt,
      }));

    if (memberMessages.length === 0) {
      return new CustomError({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'メンバーメッセージの取得に失敗しました。',
            type: 'NOT_FOUND',
            details: [
              {
                field: 'getMemberMessage',
                issue: `対象メンバーのメッセージが見つかりません。memberId=[${memberId}], orderBy=[${orderBy}], limit=[${limit}], lastEvaluatedKey=[${JSON.stringify(lastEvaluatedKey)}]`,
              },
            ],
          },
        },
      });
    }
    return {
      statusCode: 200,
      body: {
        success: true,
        data: {
          results: memberMessages,
          lastEvaluatedKey:
            searchMemberMessageEntitiesResponse.body.data.lastEvaluatedKey,
        },
      },
    };
  } catch {
    return new CustomError({
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: 'メンバーメッセージの取得に失敗しました。',
          type: 'SYSTEM_ERROR',
          details: [
            {
              field: 'getMemberMessage',
              issue: `予期せぬエラー`,
            },
          ],
        },
      },
    });
  }
};
