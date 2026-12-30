import { QueryCommand, QueryCommandOutput } from '@aws-sdk/lib-dynamodb';
import { ApiResultBase, LastEvaluatedKey } from '@magiarium/structure';
import { CustomError } from '../../common/custom-error';
import { MAGIARIUM_TABLE_NAME } from '../../constants';
import { ApiResponseBase } from '../../types/common';
import { ItemStatisticsEntity } from '../../types/entity';
import { dynamoDBDocumentClient } from './client';

type GetItemStatisticsEntitiesResult = ApiResultBase<ItemStatisticsEntity[]>;
type GetItemStatisticsEntitiesResponse =
  ApiResponseBase<GetItemStatisticsEntitiesResult>;

/**
 * 全アイテム統計情報取得処理
 * @returns アイテム統計情報リスト
 *
 * @remarks
 * - 200: 処理成功
 * - 500: システムエラー
 */
export const getItemStatisticsAll =
  async (): Promise<GetItemStatisticsEntitiesResponse> => {
    let lastEvaluatedKey: LastEvaluatedKey | undefined = undefined;
    try {
      const itemStatisticsList: ItemStatisticsEntity[] = [];
      while (true) {
        const command = {
          TableName: MAGIARIUM_TABLE_NAME,
          IndexName: 'gsi_getStatistics',
          KeyConditionExpression:
            '#gsi_getStatistics_pk = :gsi_getStatistics_pk_value',
          ExpressionAttributeNames: {
            '#gsi_getStatistics_pk': 'gsi_getStatistics_pk',
          },
          ExpressionAttributeValues: {
            ':gsi_getStatistics_pk_value': `STATISTICS`,
          },
          ...(lastEvaluatedKey && {
            ExclusiveStartKey: lastEvaluatedKey,
          }),
        };
        const response: QueryCommandOutput = await dynamoDBDocumentClient.send(
          new QueryCommand(command)
        );

        itemStatisticsList.push(
          ...((response.Items ?? []) as ItemStatisticsEntity[])
        );
        lastEvaluatedKey = response.LastEvaluatedKey;
        if (!lastEvaluatedKey) {
          break;
        }
      }
      return {
        statusCode: 200,
        body: {
          success: true,
          data: itemStatisticsList,
        },
      };
    } catch {
      return new CustomError({
        statusCode: 500,
        body: {
          success: false,
          error: {
            message: 'ビューカウントの全件取得に失敗しました。',
            type: 'SYSTEM_ERROR',
            details: [
              {
                field: 'getItemStatisticsEntities',
                issue: `lastEvaluatedKey=[${lastEvaluatedKey}]`,
              },
            ],
          },
        },
      });
    }
  };
