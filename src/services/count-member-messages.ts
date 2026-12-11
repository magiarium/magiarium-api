import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { DateTimeString, MemberId } from '@magiarium/structure';
import { MAGIARIUM_TABLE_NAME } from '../constants';
import { dynamoDBDocumentClient } from '../libs/db/client';

/**
 * メンバーメッセージカウント処理
 *
 * @param params.memberId メンバーID
 * @param params.prevAccessDateTime 前回のアクセス日時
 * @returns prevAccessDateTime以降に投稿されたメッセージの件数
 */
export const countMemberMessage = async ({
  memberId,
  prevAccessDateTime,
}: {
  memberId: MemberId;
  prevAccessDateTime: DateTimeString;
}): Promise<number> => {
  let count = 0;
  let lastEvaluatedKey: Record<string, unknown> | undefined;

  do {
    const result = await dynamoDBDocumentClient.send(
      new QueryCommand({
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
        Select: 'COUNT',
        ExclusiveStartKey: lastEvaluatedKey,
      })
    );
    count += result.Count ?? 0;
    lastEvaluatedKey = result.LastEvaluatedKey;
  } while (lastEvaluatedKey);

  return count;
};
