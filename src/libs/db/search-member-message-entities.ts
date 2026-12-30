import { QueryCommand, QueryCommandOutput } from '@aws-sdk/lib-dynamodb';
import {
  ApiResultBase,
  DateTimeString,
  LastEvaluatedKey,
  MemberId,
  MessageOrderByType,
} from '@magiarium/structure';
import { CustomError } from '../../common/custom-error';
import { MAGIARIUM_TABLE_NAME } from '../../constants';
import { ApiResponseBase } from '../../types/common';
import { MemberMessageEntity } from '../../types/entity';
import { parsePositiveInt } from '../../utils';
import { dynamoDBDocumentClient } from './client';

type SearchMemberMessageEntitiesResult = ApiResultBase<{
  results: MemberMessageEntity[];
  lastEvaluatedKey: LastEvaluatedKey;
}>;

type SearchMemberMessageEntitiesResponse =
  ApiResponseBase<SearchMemberMessageEntitiesResult>;

/**
 * メンバーメッセージエンティティ検索処理
 *
 * @param params.memberId メンバーID
 * @param params.limit メッセージ取得上限数
 * @param params.orderBy 並び順
 * @param params.lastEvaluatedKey 前回検索時の最後のキー
 *
 * @returns メンバーメッセージ取得結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const searchMemberMessageEntities = async ({
  memberId,
  limit = 10,
  orderBy = 'post_at_asc',
  lastEvaluatedKey,
}: {
  memberId: MemberId;
  limit?: number | string;
  orderBy: MessageOrderByType;
  lastEvaluatedKey?: LastEvaluatedKey;
}): Promise<SearchMemberMessageEntitiesResponse> => {
  try {
    const command: QueryCommand = new QueryCommand({
      TableName: MAGIARIUM_TABLE_NAME,
      IndexName: 'gsi_searchMemberMessage_orderByPostAt',
      KeyConditionExpression:
        '#gsi_searchMemberMessage_orderByPostAt_pk = :gsi_searchMemberMessage_orderByPostAt_pk_value',
      ExpressionAttributeNames: {
        '#gsi_searchMemberMessage_orderByPostAt_pk':
          'gsi_searchMemberMessage_orderByPostAt_pk',
      },
      ExpressionAttributeValues: {
        ':gsi_searchMemberMessage_orderByPostAt_pk_value': `MEMBER#${memberId}`,
      },
      ScanIndexForward: orderBy === 'post_at_desc' ? false : true,
      Limit: typeof limit === 'number' ? limit : parsePositiveInt(limit, 10),
      ...(lastEvaluatedKey && {
        ExclusiveStartKey: lastEvaluatedKey,
      }),
    });

    const response: QueryCommandOutput =
      await dynamoDBDocumentClient.send(command);

    if (!response?.Items || response.Items.length === 0) {
      return {
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'メンバーメッセージの取得に失敗しました。',
            type: 'NOT_FOUND',
            details: [
              {
                field: 'getMemberMessageEntities',
                issue: `対象メンバーのメッセージが見つかりません。memberId=[${memberId}], orderBy=[${orderBy}], limit=[${limit}], lastEvaluatedKey=[${JSON.stringify(lastEvaluatedKey)}].`,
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
        data: {
          results: response.Items as MemberMessageEntity[],
          lastEvaluatedKey: response.LastEvaluatedKey ?? null,
        },
      },
    };
  } catch {
    return {
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: 'メンバーメッセージの取得に失敗しました。',
          type: 'SYSTEM_ERROR',
          details: [
            {
              field: 'getMemberMessageEntities',
              issue: '予期せぬエラー',
            },
          ],
        },
      },
    };
  }
};

/**
 * メンバーメッセージ取得処理（前回アクセスした日時を起点に、前後limit件数分取得）
 *
 * @param params.memberId メンバーID
 * @param params.limit メッセージ取得上限数
 * @param params.prevAccessDateTime 前回アクセスした日時
 * @returns メンバーメッセージ取得結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 検索結果なし
 * - 500: システムエラー
 */
export const searchMemberMessageEntitiesByPrevAccessDateTime = async ({
  memberId,
  limit = 10,
  orderBy = 'post_at_asc',
  prevAccessDateTime,
}: {
  memberId: MemberId;
  limit?: number | string;
  orderBy: MessageOrderByType;
  prevAccessDateTime?: DateTimeString;
}): Promise<SearchMemberMessageEntitiesResponse> => {
  try {
    const command: QueryCommand =
      orderBy === 'post_at_asc'
        ? new QueryCommand({
            TableName: MAGIARIUM_TABLE_NAME,
            IndexName: 'gsi_searchMemberMessage_orderByPostAt',
            KeyConditionExpression: '#pk = :pk AND #sk >= :sk',
            ExpressionAttributeNames: {
              '#pk': 'gsi_searchMemberMessage_orderByPostAt_pk',
              '#sk': 'gsi_searchMemberMessage_orderByPostAt_sk',
            },
            ExpressionAttributeValues: {
              ':pk': `MEMBER#${memberId}`,
              ':sk': `POST_AT#${prevAccessDateTime}`,
            },
            ScanIndexForward: true,
            Limit:
              typeof limit === 'number' ? limit : parsePositiveInt(limit, 10),
          })
        : new QueryCommand({
            TableName: MAGIARIUM_TABLE_NAME,
            IndexName: 'gsi_searchMemberMessage_orderByPostAt',
            KeyConditionExpression: '#pk = :pk AND #sk < :sk',
            ExpressionAttributeNames: {
              '#pk': 'gsi_searchMemberMessage_orderByPostAt_pk',
              '#sk': 'gsi_searchMemberMessage_orderByPostAt_sk',
            },
            ExpressionAttributeValues: {
              ':pk': `MEMBER#${memberId}`,
              ':sk': `POST_AT#${prevAccessDateTime}`,
            },
            ScanIndexForward: false,
            Limit:
              typeof limit === 'number' ? limit : parsePositiveInt(limit, 10),
          });

    const response: QueryCommandOutput =
      await dynamoDBDocumentClient.send(command);

    if (!response?.Items || response.Items.length === 0) {
      return new CustomError({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'メンバーメッセージの取得に失敗しました。',
            type: 'NOT_FOUND',
            details: [
              {
                field: 'getMemberMessageEntitiesByPrevAccessDateTime',
                issue: `対象メンバーのメッセージが見つかりません。memberId=[${memberId}], limit=[${limit}], prevAccessDateTime=[${JSON.stringify(prevAccessDateTime)}]`,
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
          results: response.Items as MemberMessageEntity[],
          lastEvaluatedKey: response.LastEvaluatedKey ?? null,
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
              field: 'getMemberMessageEntitiesByPrevAccessDateTime',
              issue: '予期せぬエラー',
            },
          ],
        },
      },
    });
  }
};
