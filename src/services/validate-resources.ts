import { ApiResultBase, ErrorDetail } from '@magiarium/structure';
import { ExtractedResource } from '@magiarium/structure/dist/libs/extractor/type';
import { CustomError } from '../common/custom-error';
import { checkS3ObjectExists } from '../libs/s3/head-s3-object';
import { ApiResponseBase } from '../types/common';

type ValidateResourceResponse = ApiResponseBase<ApiResultBase<undefined>>;

/**
 * リソース検証処理
 * ※実際にS3を見て存在チェックを実施する。
 *
 * @param params.resources リソースデータ配列
 * @returns 検証結果
 */
export const validateResources = async (
  resources: ExtractedResource[]
): Promise<ValidateResourceResponse> => {
  try {
    if (resources.length === 0) {
      return {
        statusCode: 200,
        body: {
          success: true,
          data: undefined,
        },
      };
    }
    const resouceValidateResult = await Promise.all(
      resources.map(async (resource) => {
        const response = await checkS3ObjectExists(resource.resourcePath);
        if (response.statusCode !== 200) {
          return {
            field: resource.fromField,
            issue: `対象リソースが見つかりません。path=[${resource.resourcePath}]`,
          } as ErrorDetail;
        }
        return null;
      })
    );
    const errors = resouceValidateResult.filter(
      (error): error is ErrorDetail => error !== null
    );
    if (errors.length > 0) {
      return new CustomError({
        statusCode: 400,
        body: {
          success: false,
          error: {
            message: '下書きリソース存在チェックエラー',
            type: 'VALIDATION_ERROR',
            details: errors,
          },
        },
      });
    }

    return {
      statusCode: 200,
      body: {
        success: true,
        data: undefined,
      },
    };
  } catch {
    return new CustomError({
      statusCode: 500,
      body: {
        success: false,
        error: { message: '予期せぬエラー', type: 'SYSTEM_ERROR' },
      },
    });
  }
};
