import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import {
  extractTiptapResources,
  getNowDateTimeString,
  MemberId,
  Message,
  PostMemberMessageResult,
  validateMemberMessage,
} from '@magiarium/structure';
import { CustomError } from '../common/custom-error';
import { MAGIARIUM_TABLE_NAME } from '../constants';
import { dynamoDBDocumentClient } from '../libs/db/client';
import { ApiResponseBase } from '../types/common';
import { MemberMessageEntity } from '../types/entity';
import { validateResources } from './validate-resources';

type PostMemberMessageResponse = ApiResponseBase<PostMemberMessageResult>;

/**
 * メンバーメッセージ投稿処理
 *
 * @param params.memberId メッセージ投稿メンバーID
 * @param params.message メッセージ本体
 * @returns メンバーメッセージ投稿処理結果
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正（バリデートエラー）
 * - 500: システムエラー
 */
export const postMemberMessage = async ({
  memberId,
  message,
}: {
  memberId: MemberId;
  message: Message;
}): Promise<PostMemberMessageResponse> => {
  try {
    const validateResult = validateMemberMessage(message);
    if (!validateResult.success) {
      return new CustomError({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: 'メッセージのバリデーションチェックに失敗しました。',
            type: 'VALIDATION_ERROR',
            details: validateResult.error.details,
          },
        },
      });
    } // リソースチェック
    const resources = extractTiptapResources(message);
    const validateResourcesResult = await validateResources(resources);
    if (validateResourcesResult.statusCode !== 200) {
      return new CustomError({
        statusCode: validateResourcesResult.statusCode,
        body: validateResourcesResult.body,
      });
    }

    try {
      const nowDateTimeString = getNowDateTimeString();
      const command = new TransactWriteCommand({
        TransactItems: [
          {
            ConditionCheck: {
              TableName: MAGIARIUM_TABLE_NAME,
              Key: {
                pk: `MEMBER#${memberId}`,
                sk: 'PROFILE',
              },
              ConditionExpression: 'attribute_exists(pk)',
            },
          },
          {
            Put: {
              TableName: MAGIARIUM_TABLE_NAME,
              Item: {
                pk: `MEMBER#${memberId}`,
                sk: `MESSAGE#${nowDateTimeString}`,
                memberId: memberId,
                messageId: nowDateTimeString,
                content: message,
                postAt: nowDateTimeString,
                gsi_searchMemberMessage_orderByPostAt_pk: `MEMBER#${memberId}`,
                gsi_searchMemberMessage_orderByPostAt_sk: `POST_AT#${nowDateTimeString}`,
              } as MemberMessageEntity,
            },
          },
        ],
      });

      await dynamoDBDocumentClient.send(command);
    } catch {
      return new CustomError({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: 'メッセージの保存に失敗しました。',
            type: 'SYSTEM_ERROR',
            details: [
              {
                field: 'postMemberMessage',
                issue: `メンバーメッセージのDB保存に失敗しました。memberId=[${memberId}]. message=[${JSON.stringify(message)}].`,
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
        data: undefined,
      },
    };
  } catch {
    return new CustomError({
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: '予期せぬエラー',
          type: 'SYSTEM_ERROR',
        },
      },
    });
  }
};
