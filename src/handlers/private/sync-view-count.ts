import { ApiResultBase, ErrorDetail } from '@magiarium/structure';
import { APIGatewayProxyResult } from 'aws-lambda';
import { CustomError } from '../../common/custom-error';
import { convertLambdaResponse } from '../../common/response';
import { TO_SYSTEM_MESSAGE_ADDRESS } from '../../constants';
import { getItemStatisticsAll } from '../../libs/db/get-item-statistics-entities';
import { sendSystemMail } from '../../libs/ses/send-system-mail';
import { syncViewCountToMetadata } from '../../services/sync-view-count-to-metadata';
import { ApiResponseBase, ItemStaticsInfo } from '../../types/common';

type SyncViewCountsResult = ApiResultBase<undefined>;

type SyncViewCountsResponse = ApiResponseBase<SyncViewCountsResult>;

/**
 * 閲覧数同期処理
 *
 * @param event API Gatewayから渡されるリクエストイベント
 * @returns 閲覧数同期処理結果を含むLambdaレスポンス
 *
 * @remarks
 * - 200: 処理成功
 * - 400: パラメータ不正
 * - 500: システムエラー
 */
export const syncViewCountHandler =
  async (): Promise<APIGatewayProxyResult> => {
    let response: SyncViewCountsResponse;
    try {
      // DynamoDBから統計情報（ビューカウント）を全件取得
      const getItemStatisticsAllResponse = await getItemStatisticsAll();
      if (!getItemStatisticsAllResponse.body.success) {
        throw new CustomError<SyncViewCountsResult>({
          statusCode: getItemStatisticsAllResponse.statusCode,
          body: getItemStatisticsAllResponse.body,
        });
      }
      const statistics = getItemStatisticsAllResponse.body.data.map(
        (entity) => ({
          itemId: entity.itemId,
          itemType: entity.itemType,
          viewCount: entity.viewCount,
        })
      );

      // 各メタデータに対して最新のビューカウントを反映
      const syncViewCountToMetadataResponse =
        await syncViewCountToMetadata(statistics);
      if (!syncViewCountToMetadataResponse.body.success) {
        throw new CustomError<SyncViewCountsResult>({
          statusCode: syncViewCountToMetadataResponse.statusCode,
          body: syncViewCountToMetadataResponse.body,
        });
      }
      // 結果更新
      const updatedItems: ItemStaticsInfo[] =
        syncViewCountToMetadataResponse.body.data.updated;
      const failureItems: ErrorDetail[] =
        syncViewCountToMetadataResponse.body.data.failures;
      // 結果通知
      if (failureItems.length !== 0) {
        await sendSystemMail({
          toAddresses: [TO_SYSTEM_MESSAGE_ADDRESS],
          title: '[バッチ処理完了通知]',
          content: `
        ビューカウントの更新処理が完了しました。（更新失敗) \n
        【更新対象一覧】\n
        ${JSON.stringify(updatedItems)}\n
        【更新失敗対象一覧】\n
        ${JSON.stringify(failureItems)}
        `,
        });
        throw new CustomError<SyncViewCountsResult>({
          statusCode: 500,
          body: {
            success: false,
            error: {
              message: '一部アイテムの閲覧数更新に失敗しました。',
              type: 'SYSTEM_ERROR',
              details: failureItems,
            },
          },
        });
      }
      await sendSystemMail({
        toAddresses: [TO_SYSTEM_MESSAGE_ADDRESS],
        title: '[バッチ処理完了通知]',
        content: `ビューカウントの更新処理が完了しました。（更新成功）\n【更新対象一覧】\n${JSON.stringify(updatedItems)}`,
      });
      // 全件成功した場合のみ成功扱い
      response = {
        statusCode: 200,
        body: {
          success: true,
          data: undefined,
        },
      };
    } catch (error) {
      if (error instanceof CustomError) {
        response = error;
      } else {
        response = {
          statusCode: 500,
          body: {
            success: false,
            error: {
              message: '予期せぬエラー',
              type: 'SYSTEM_ERROR',
            },
          },
        };
      }
      // EventBridge的に失敗扱いにするため、レスポンスではなく例外を投げる
      throw Error('予期せぬエラーで更新処理に失敗しました。');
    }
    return convertLambdaResponse<SyncViewCountsResult>()(response);
  };
