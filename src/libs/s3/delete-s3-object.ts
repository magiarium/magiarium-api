import { DeleteObjectCommand, NoSuchKey } from '@aws-sdk/client-s3';
import { ApiResultBase } from '@magiarium/structure';
import { CustomError } from '../../common/custom-error';
import { MAGIARIUM_BUCKET_NAME } from '../../constants';
import { ApiResponseBase } from '../../types/common';
import { s3Client } from './client';

/**
 * S3オブジェクト削除処理
 *
 * @param path オブジェクトのパス
 * @returns オブジェクト削除処理結果
 *
 * @remarks
 * - 200: 処理成功
 * - 404: 対象オブジェクトが存在しないエラー
 * - 500: 予期せぬエラー
 */
export const deleteS3Object = async (
  path: string
): Promise<ApiResponseBase<ApiResultBase<undefined>>> => {
  try {
    const command = new DeleteObjectCommand({
      Bucket: MAGIARIUM_BUCKET_NAME,
      Key: path,
    });

    await s3Client.send(command);

    return {
      statusCode: 200,
      body: {
        success: true,
        data: undefined,
      },
    };
  } catch (error) {
    if (
      error instanceof NoSuchKey ||
      (error instanceof Error && error.name === 'NoSuchKey')
    ) {
      return new CustomError({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: '対象オブジェクトの削除に失敗しました。',
            type: 'BUSINESS_ERROR',
            details: [
              {
                field: 'deleteS3Object',
                issue: `対象オブジェクトがS3バケットに存在しません。path=[${path}]`,
              },
            ],
          },
        },
      });
    }
    return new CustomError({
      statusCode: 500,
      body: {
        success: false,
        error: {
          message: '対象オブジェクトの削除に失敗しました。',
          type: 'SYSTEM_ERROR',
          details: [
            {
              field: 'deleteS3Object',
              issue: '予期せぬエラー',
            },
          ],
        },
      },
    });
  }
};
