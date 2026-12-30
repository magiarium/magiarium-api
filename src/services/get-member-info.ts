import {
  ApiResultBase,
  DateTimeString,
  MemberInfo,
} from '@magiarium/structure';
import { CustomError } from '../common/custom-error';
import { ApiResponseBase } from '../types/common';
import { countMemberMessage } from './count-member-messages';
import { getMemberProfile } from './get-member-profile';
import { searchMemberMessage } from './search-member-message';

type GetAllMemberInfoResult = ApiResultBase<MemberInfo[]>;
type GetAllMemberInfoResponse = ApiResponseBase<GetAllMemberInfoResult>;

/**
 * メンバー情報取得処理
 *
 * @param params.prevAccessDateTime 前回アクセスした日時
 * @returns メンバー情報取得結果（メンバープロファイル＋最新メッセージ＋新規メッセージ件数）
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const getMemberInfo = async ({
  prevAccessDateTime,
}: {
  prevAccessDateTime?: DateTimeString;
}): Promise<GetAllMemberInfoResponse> => {
  // メンバープロフィール取得
  const getMemberProfileResponse = await getMemberProfile();
  if (!getMemberProfileResponse.body.success) {
    return new CustomError({
      statusCode: getMemberProfileResponse.statusCode,
      body: {
        success: false,
        error: getMemberProfileResponse.body.error,
      },
    });
  }
  // メンバーごとに、最新メッセージ+新規メッセージ件数を取得
  const memberInfo: MemberInfo[] = [];
  await Promise.all(
    getMemberProfileResponse.body.data.map(async (targetValue) => {
      const latestMemberMessageResponse = await searchMemberMessage({
        memberId: targetValue.memberId,
        limit: 1,
        orderBy: 'post_at_asc',
      });
      const messages = latestMemberMessageResponse.body.success
        ? latestMemberMessageResponse.body.data.results
        : [];
      if (prevAccessDateTime && messages[0]?.postAt > prevAccessDateTime) {
        // 前回アクセス済みの場合、newMessageCountを取得(カウントに失敗した場合もクリティカルではないため、エラーにはしない)
        const countNewMessageResponse = await countMemberMessage({
          memberId: targetValue.memberId,
          prevAccessDateTime: prevAccessDateTime,
        });

        memberInfo.push({
          ...targetValue,
          latestMessage: messages[0],
          newMessageCount: countNewMessageResponse,
        });
      } else {
        // それ以外の場合は新規アクセスも含めて未読メッセージはなし
        memberInfo.push({
          ...targetValue,
          latestMessage: messages[0],
          newMessageCount: 0,
        });
      }
    })
  );

  return {
    statusCode: 200,
    body: {
      success: true,
      data: memberInfo,
    },
  };
};
