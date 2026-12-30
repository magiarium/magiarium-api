import { ApiResultBase, MemberProfile } from '@magiarium/structure';
import { CustomError } from '../common/custom-error';
import { getMemberProfileEntities } from '../libs/db/get-member-profile-entities';
import { ApiResponseBase } from '../types/common';

type GetMemberProfileResult = ApiResultBase<MemberProfile[]>;
type GetMemberProfileResponse = ApiResponseBase<GetMemberProfileResult>;

/**
 * メンバープロフィール取得処理
 *
 * @returns メンバープロフィール取得結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const getMemberProfile = async (): Promise<GetMemberProfileResponse> => {
  try {
    const getMemberProfileEntitiesResponse = await getMemberProfileEntities();
    if (!getMemberProfileEntitiesResponse.body.success) {
      return new CustomError({
        statusCode: getMemberProfileEntitiesResponse.statusCode,
        body: {
          success: false,
          error: getMemberProfileEntitiesResponse.body.error,
        },
      });
    }
    const memberProfiles: MemberProfile[] =
      getMemberProfileEntitiesResponse.body.data.map((entity) => ({
        memberId: entity.memberId,
        name: entity.name,
        selfIntroduction: entity.selfIntroduction,
        icon: entity.icon,
        header: entity.header,
        externalServices: entity.externalServices,
      }));

    if (memberProfiles.length === 0) {
      return new CustomError({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'メンバープロフィールの取得に失敗しました。',
            type: 'NOT_FOUND',
            details: [
              {
                field: 'getMemberProfile',
                issue: `メンバープロフィールが見つかりません。`,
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
        data: memberProfiles,
      },
    };
  } catch {
    return new CustomError({
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: `メンバープロフィールの取得に失敗しました。`,
          type: 'SYSTEM_ERROR',
          details: [
            {
              field: 'getMemberProfile',
              issue: `予期せぬエラー`,
            },
          ],
        },
      },
    });
  }
};
