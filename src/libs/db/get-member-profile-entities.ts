import { QueryCommand, QueryCommandOutput } from '@aws-sdk/lib-dynamodb';
import { ApiResultBase } from '@magiarium/structure';
import { CustomError } from '../../common/custom-error';
import { MAGIARIUM_TABLE_NAME } from '../../constants';
import { ApiResponseBase } from '../../types/common';
import { MemberProfileEntity } from '../../types/entity';
import { dynamoDBDocumentClient } from './client';

type GetMemberProfileResult = ApiResultBase<MemberProfileEntity[]>;
type GetMemberProfileResponse = ApiResponseBase<GetMemberProfileResult>;

/**
 * メンバーエンティティ取得処理
 *
 *
 * @returns メンバー取得結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const getMemberProfileEntities =
  async (): Promise<GetMemberProfileResponse> => {
    try {
      // メンバーIDの指定がない場合は全件取得
      const command = new QueryCommand({
        TableName: MAGIARIUM_TABLE_NAME,
        IndexName: 'gsi_getMemberProfile',
        KeyConditionExpression:
          '#gsi_getMemberProfile_pk = :gsi_getMemberProfile_pk_value',
        ExpressionAttributeNames: {
          '#gsi_getMemberProfile_pk': 'gsi_getMemberProfile_pk',
        },
        ExpressionAttributeValues: {
          ':gsi_getMemberProfile_pk_value': `MEMBER#PROFILE`,
        },
      });
      const response: QueryCommandOutput =
        await dynamoDBDocumentClient.send(command);

      if (!response?.Items || response.Items.length === 0) {
        return {
          statusCode: 404,
          body: {
            success: false,
            error: {
              message: 'メンバープロフィールの取得に失敗しました。',
              type: 'NOT_FOUND',
              details: [
                {
                  field: 'getMemberProfileEntities',
                  issue: `メンバープロフィールが見つかりません。.`,
                },
              ],
            },
          },
        };
      }

      const results = response.Items as MemberProfileEntity[];

      return {
        statusCode: 200,
        body: {
          success: true,
          data: results,
        },
      };
    } catch {
      return new CustomError({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: 'メンバープロフィールの取得に失敗しました。',
            type: 'SYSTEM_ERROR',
            details: [
              {
                field: 'getMemberProfileEntities',
                issue: '予期せぬエラー',
              },
            ],
          },
        },
      });
    }
  };
