import { PutCommand } from '@aws-sdk/lib-dynamodb';
import {
  CustomError,
  extractMemberProfileResources,
  MemberProfile,
  PutMemberProfileResult,
  validateMemberProfile,
} from '@magiarium/structure';
import { MAGIARIUM_TABLE_NAME } from '../constants';
import { dynamoDBDocumentClient } from '../libs/db/client';
import { ApiResponseBase } from '../types/common';
import { MemberProfileEntity } from '../types/entity';
import { validateResources } from './validate-resources';

type GetMemberInfoResponse = ApiResponseBase<PutMemberProfileResult>;

/**
 * メンバープロフィール登録処理
 *
 * @param memberProfile メンバープロフィール
 * @returns メンバープロフィール登録処理結果
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正（バリデートエラー）
 * - 500: システムエラー
 */
export const putMemberProfile = async (
  memberProfile: MemberProfile
): Promise<GetMemberInfoResponse> => {
  try {
    // バリデートチェック
    const validateMemberProfileResult = validateMemberProfile(memberProfile);
    if (!validateMemberProfileResult.success) {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message:
              'メンバープロフィールのバリデーションチェックに失敗しました。',
            details: validateMemberProfileResult.error?.details,
          },
        },
      });
    }
    // リソースチェック
    const resources = extractMemberProfileResources(memberProfile);
    const validateResourcesResult = await validateResources(resources);
    if (validateResourcesResult.statusCode !== 200) {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: validateResourcesResult.statusCode,
        body: validateResourcesResult.body,
      });
    }

    // 保存処理
    try {
      const command = new PutCommand({
        TableName: MAGIARIUM_TABLE_NAME,
        Item: {
          ...memberProfile,

          pk: `MEMBER#${memberProfile.memberId}`,

          sk: `PROFILE`,

          gsi_getMemberProfile_pk: 'MEMBER#PROFILE',
        } as MemberProfileEntity,
      });
      await dynamoDBDocumentClient.send(command);
    } catch {
      throw new CustomError<PutMemberProfileResult>({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: 'メンバープロフィール保存エラー',
            details: [
              {
                field: 'putItemData',
                errorType: 'SYSTEM_ERROR',
                issue: `メンバープロフィールのDB保存に失敗しました。memberProfile=[${JSON.stringify(memberProfile)}].`,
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
        results: undefined,
      },
    };
  } catch {
    return {
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: '予期せぬエラー',
        },
      },
    };
  }
};
