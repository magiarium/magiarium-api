import { ItemMetadata, ItemType } from '@magiarium/structure';
import { ItemMetadataEntity } from '../types/entity';

/**
 * Entityをアイテムメタデータに変換する処理
 *
 * @param itemMetadataEntity アイテムメタデータEntity
 * @returns アイテムメタデータ
 */
export const convertItemMetadataFromEntity = <T extends ItemType = ItemType>(
  itemMetadataEntity: ItemMetadataEntity<T>
): ItemMetadata<T> => {
  switch (itemMetadataEntity.itemType) {
    case 'blog':
      return {
        itemId: itemMetadataEntity.itemId,
        itemType: itemMetadataEntity.itemType,
        itemState: itemMetadataEntity.itemState,
        author: itemMetadataEntity.author,
        title: itemMetadataEntity.title,
        description: itemMetadataEntity.description,
        searchKey: itemMetadataEntity.searchKey,
        thumbnailImage: itemMetadataEntity.thumbnailImage,
        ogpImage: itemMetadataEntity.ogpImage,
        createdAt: itemMetadataEntity.createdAt,
        updatedAt: itemMetadataEntity.updatedAt,
        publishedAt: itemMetadataEntity.publishedAt,
        viewCount: itemMetadataEntity.viewCount,
      };
    default:
      throw new Error(
        `Entityに不正なアイテム種別が検出されました。itemId=[${itemMetadataEntity.itemId}], itemType=[${itemMetadataEntity.itemType}].`
      );
  }
};
