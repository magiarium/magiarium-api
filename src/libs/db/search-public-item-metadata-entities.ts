import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import {
  ApiResultBase,
  ItemType,
  LastEvaluatedKey,
  MetadataOrderByType,
} from '@magiarium/structure';
import { CustomError } from '../../common/custom-error';
import { MAGIARIUM_TABLE_NAME } from '../../constants';
import { ApiResponseBase } from '../../types/common';
import { PublicItemMetadataEntity } from '../../types/entity';
import { parsePositiveInt } from '../../utils';
import { dynamoDBDocumentClient } from './client';

type SearchPublicItemMetadataEntitiesResult<T extends ItemType = ItemType> =
  ApiResultBase<{
    results: PublicItemMetadataEntity<T>[];
    lastEvaluatedKey: LastEvaluatedKey;
  }>;

type SearchPublicItemMetadataEntitiesResponse<T extends ItemType = ItemType> =
  ApiResponseBase<SearchPublicItemMetadataEntitiesResult<T>>;

/**
 * 公開済みアイテムメタデータ検索処理
 *
 * @param params.itemType アイテム種別
 * @param params.orderBy 並び順
 * @param params.limit 取得上限
 * @param params.lastEvaluatedKey 前回検索時の最後のキー
 * @return アイテムメタデータ検索結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 検索結果なし
 * - 500: 予期せぬエラー
 */
export const searchPublicItemMetadataEntities = async <
  T extends ItemType = ItemType,
>({
  itemType,
  orderBy = 'published_at_desc',
  limit = 10,
  lastEvaluatedKey,
}: {
  itemType: T;
  orderBy?: MetadataOrderByType;
  limit?: string | number;
  lastEvaluatedKey?: LastEvaluatedKey;
}): Promise<SearchPublicItemMetadataEntitiesResponse<T>> => {
  try {
    let command;
    if (orderBy && orderBy.match('^view_count_.+')) {
      command = {
        TableName: MAGIARIUM_TABLE_NAME,
        IndexName: 'gsi_searchMetadata_orderByViewCount',
        KeyConditionExpression:
          '#gsi_searchMetadata_orderByViewCount_pk = :gsi_searchMetadata_orderByViewCount_pk_value',
        ExpressionAttributeNames: {
          '#gsi_searchMetadata_orderByViewCount_pk':
            'gsi_searchMetadata_orderByViewCount_pk',
        },
        ExpressionAttributeValues: {
          ':gsi_searchMetadata_orderByViewCount_pk_value': `ITEMTYPE#${itemType}`,
        },
        ScanIndexForward: orderBy === 'view_count_desc' ? false : true,
        Limit: typeof limit === 'number' ? limit : parsePositiveInt(limit, 10),
      };
      if (lastEvaluatedKey) {
        command = {
          ...command,
          ExclusiveStartKey: {
            pk: lastEvaluatedKey.pk,
            sk: lastEvaluatedKey.sk,
            gsi_searchMetadata_orderByViewCount_pk: lastEvaluatedKey.gsiPk,
            gsi_searchMetadata_orderByViewCount_sk: lastEvaluatedKey.gsiSk,
          },
        };
      }
    } else {
      command = {
        TableName: MAGIARIUM_TABLE_NAME,
        IndexName: 'gsi_searchMetadata_orderByPublishedAt',
        KeyConditionExpression:
          '#gsi_searchMetadata_orderByPublishedAt_pk = :gsi_searchMetadata_orderByPublishedAt_pk_value',
        ExpressionAttributeNames: {
          '#gsi_searchMetadata_orderByPublishedAt_pk':
            'gsi_searchMetadata_orderByPublishedAt_pk',
        },
        ExpressionAttributeValues: {
          ':gsi_searchMetadata_orderByPublishedAt_pk_value': `ITEMTYPE#${itemType}`,
        },
        ScanIndexForward: orderBy === 'published_at_desc' ? false : true,
        Limit: typeof limit === 'number' ? limit : parsePositiveInt(limit, 10),
      };
      if (lastEvaluatedKey) {
        command = {
          ...command,
          ExclusiveStartKey: {
            pk: lastEvaluatedKey.pk,
            sk: lastEvaluatedKey.sk,
            gsi_searchMetadata_orderByPublishedAt_pk: lastEvaluatedKey.gsiPk,
            gsi_serachMetadata_orderByPublishedAt_sk: lastEvaluatedKey.gsiSk,
          },
        };
      }
    }

    const response = await dynamoDBDocumentClient.send(
      new QueryCommand(command)
    );

    if (!response?.Items) {
      return new CustomError({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: '公開済みアイテムメタデータ取得エラー',
            type: 'NOT_FOUND',
            details: [
              {
                field: 'searchPublicItemMetadataEntities',
                issue: `対象アイテムが見つかりません。itemType=[${itemType}], lastEvaluatedKey=[${JSON.stringify(lastEvaluatedKey)}]`,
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
          results: response.Items as PublicItemMetadataEntity<T>[],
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
          message: '公開済みアイテムメタデータ取得エラー',
          type: 'SYSTEM_ERROR',
          details: [
            {
              field: 'searchPublicItemMetadataEntities',
              issue: '予期せぬエラー',
            },
          ],
        },
      },
    });
  }
};
