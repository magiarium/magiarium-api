import { TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { ApiResultBase, ItemMetadata } from '@magiarium/structure';
import { CustomError } from '../common/custom-error';
import { MAGIARIUM_TABLE_NAME } from '../constants';
import { dynamoDBDocumentClient } from '../libs/db/client';
import { ApiResponseBase } from '../types/common';
import { PublicItemMetadataEntity } from '../types/entity';
import { toZeroPadNumber } from '../utils';

type PublishItemMetadataResult = ApiResultBase<ItemMetadata>;
type PublishItemMetadataResponse = ApiResponseBase<PublishItemMetadataResult>;

/**
 * アイテムメタデータ公開処理
 *
 * @param draftItemMetadata 下書きアイテムメタデータ
 * @returns アイテムメタデータ公開処理結果
 *
 * @remarks
 * - 200: 処理成功
 * - 500: システムエラー
 */
export const publishItemMetadata = async (
  toItemMetadata: ItemMetadata
): Promise<PublishItemMetadataResponse> => {
  const transactItems = [];

  const { itemId, itemType } = toItemMetadata;
  const metadataEntity: PublicItemMetadataEntity<typeof itemType> = {
    // メタデータ本体
    ...toItemMetadata,
    pk: `ITEM#${itemId}`,
    sk: `METADATA#${itemType}`,
    // GSIも更新
    gsi_itemType_publishedAt_pk: `ITEMTYPE#${itemType}`,
    gsi_itemType_publishedAt_sk: `PUBLISHED_AT#${toItemMetadata.publishedAt}`,

    // メタデータ検索用
    gsi_itemType_viewCount_pk: `ITEMTYPE#${itemType}`,
    gsi_itemType_viewCount_sk: `VIEWCOUNTD#${toZeroPadNumber({
      number: toItemMetadata.viewCount,
    })}`,
  };
  console.log(metadataEntity);
  transactItems.push({
    Put: {
      TableName: MAGIARIUM_TABLE_NAME,
      Item: metadataEntity,
    },
  });
  // 新規作成の場合、Statisticsレコードも新規追加
  transactItems.push({
    Update: {
      TableName: MAGIARIUM_TABLE_NAME,
      Key: {
        pk: `ITEM#${itemId}`,
        sk: `STATISTICS#${itemType}`,
      },
      UpdateExpression: `
      SET
        viewCount = if_not_exists(viewCount, :viewCount),
        gsi_statistics_viewCount_pk = if_not_exists(gsi_statistics_viewCount_pk, :gsiPk),
        gsi_statistics_viewCount_sk = if_not_exists(gsi_statistics_viewCount_sk, :gsiSk)
    `,
      ExpressionAttributeValues: {
        ':viewCount': 0,
        ':gsiPk': `STATISTICS#${itemType}`,
        ':gsiSk': `ITEM#${itemId}`,
      },
    },
  });
  try {
    await dynamoDBDocumentClient.send(
      new TransactWriteCommand({
        TransactItems: transactItems,
      })
    );
    return {
      statusCode: 200,
      body: {
        success: true,
        results: toItemMetadata,
      },
    };
  } catch {
    throw new CustomError<PublishItemMetadataResult>({
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: 'アイテムデータの公開処理に失敗しました。',
          details: [
            {
              field: 'putPublicItemData',
              errorType: 'SYSTEM_ERROR',
              issue: 'DB書き込みエラー',
            },
          ],
        },
      },
    });
  }
};
