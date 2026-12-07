import { QueryCommand, QueryCommandOutput } from '@aws-sdk/lib-dynamodb';
import {
  ApiResultBase,
  CustomError,
  DateTimeString,
  LastEvaluatedKey,
  MemberId,
  MessageOrderByType,
} from '@magiarium/structure';
import { MAGIARIUM_TABLE_NAME } from '../../constants';
import { ApiResponseBase } from '../../types/common';
import { MemberMessageEntity } from '../../types/entity';
import { parsePositiveInt } from '../../utils';
import { dynamoDBDocumentClient } from './client';

type GetMemberMessageEntitiesResult = ApiResultBase<MemberMessageEntity[]>;
type GetMemberMessageEntitiesResponse =
  ApiResponseBase<GetMemberMessageEntitiesResult>;

/**
 * メンバーメッセージエンティティ取得処理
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
export const getMemberMessageEntities = async ({
  memberId,
  limit = 10,
  orderBy = 'post_at_asc',
  lastEvaluatedKey,
}: {
  memberId: MemberId;
  limit: number;
  orderBy: MessageOrderByType;
  lastEvaluatedKey?: LastEvaluatedKey;
}): Promise<GetMemberMessageEntitiesResponse> => {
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
        ExclusiveStartKey: {
          pk: lastEvaluatedKey.pk,
          sk: lastEvaluatedKey.sk,
          gsi_searchMemberMessage_orderByPostAt_pk: lastEvaluatedKey.gsiPk,
          gsi_searchMemberMessage_orderByPostAt_sk: lastEvaluatedKey.gsiSk,
        },
      }),
    });

    const response: QueryCommandOutput =
      await dynamoDBDocumentClient.send(command);

    if (!response?.Items) {
      throw new CustomError<GetMemberMessageEntitiesResult>({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'メンバーメッセージの取得に失敗しました。',
            details: [
              {
                field: 'getMemberMessageEntities',
                errorType: 'NOT_FOUND',
                issue: `対象メンバーのメッセージが見つかりません。memberId=[${memberId}], orderBy=[${orderBy}], limit=[${limit}], lastEvaluatedKey=[${JSON.stringify(lastEvaluatedKey)}]`,
              },
            ],
          },
        },
      });
    }
    const results = response.Items as MemberMessageEntity[];

    return {
      statusCode: 200,
      body: {
        success: true,
        results: results,
      },
    };
  } catch (error) {
    if (error instanceof CustomError) {
      return error;
    }
    return {
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: 'メンバーメッセージの取得に失敗しました。',
          details: [
            {
              field: 'getMemberMessageEntities',
              errorType: 'SYSTEM_ERROR',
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
export const getMemberMessageEntitiesByPrevAccessDateTime = async ({
  memberId,
  limit = 10,
  prevAccessDateTime,
}: {
  memberId: MemberId;
  limit?: number;
  prevAccessDateTime?: DateTimeString;
}): Promise<GetMemberMessageEntitiesResponse> => {
  try {
    const prevCommand = new QueryCommand({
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
      Limit: limit,
    });

    // 後の10件（基準日時以降のデータ）
    const nextCommand = new QueryCommand({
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
      Limit: limit,
    });

    const [prevResult, nextResult] = await Promise.all([
      dynamoDBDocumentClient.send(prevCommand),
      dynamoDBDocumentClient.send(nextCommand),
    ]);

    const results: MemberMessageEntity[] = [
      ...(prevResult.Items ?? []).reverse(),
      ...(nextResult.Items ?? []),
    ] as MemberMessageEntity[];
    if (results.length === 0) {
      throw new CustomError<GetMemberMessageEntitiesResult>({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'メンバーメッセージの取得に失敗しました。',
            details: [
              {
                field: 'getMemberMessageEntitiesByPrevAccessDateTime',
                errorType: 'NOT_FOUND',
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
        results: results,
      },
    };
  } catch (error) {
    if (error instanceof CustomError) {
      return error;
    }
    return {
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: 'メンバーメッセージの取得に失敗しました。',
          details: [
            {
              field: 'getMemberMessageEntitiesByPrevAccessDateTime',
              errorType: 'SYSTEM_ERROR',
              issue: '予期せぬエラー',
            },
          ],
        },
      },
    };
  }
};
