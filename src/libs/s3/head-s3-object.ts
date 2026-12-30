import { HeadObjectCommand, S3ServiceException } from '@aws-sdk/client-s3';
import { ApiResultBase } from '@magiarium/structure';
import { CustomError } from '../../common/custom-error';
import { MAGIARIUM_BUCKET_NAME } from '../../constants';
import { ApiResponseBase } from '../../types/common';
import { s3Client } from './client';

export type CheckS3ObjectExists = ApiResponseBase<ApiResultBase<undefined>>;

/**
 * S3オブジェクトの存在チェックを実施する
 * ※getS3Objectでも問題ないが、こちらの方が不要なデータのやりとりが発生しない
 *
 * @param path チェック対象パス
 * @returns 検証結果
 */
export const checkS3ObjectExists = async (
  path: string
): Promise<CheckS3ObjectExists> => {
  try {
    const command = new HeadObjectCommand({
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
      error instanceof S3ServiceException &&
      error.$metadata.httpStatusCode === 404
    ) {
      return new CustomError({
        statusCode: 404,
        body: {
          success: false,
          error: {
            message: 'S3オブジェクト存在チェックエラー',
            type: 'NOT_FOUND',
            details: [
              {
                field: `checkS3ObjectExists`,
                issue: `対象オブジェクトがS3バケット配下に存在しません。path=[${path}].`,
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
        error: { message: '予期せぬエラー', type: 'SYSTEM_ERROR' },
      },
    });
  }
};
