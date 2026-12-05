import { ItemMetadata, ItemType } from '@magiarium/structure';
import { DraftItemMetadataEntity, ItemMetadataEntity } from '../types/entity';

/**
 * Entityをアイテムメタデータに変換する処理
 *
 * @param itemMetadataEntity アイテムメタデータEntity
 * @returns アイテムメタデータ
 */
export const convertItemMetadataFromEntity = <T extends ItemType = ItemType>(
  itemMetadataEntity: ItemMetadataEntity<T>
): ItemMetadata<T> => {
  if (isDraftItemMetadataEntity(itemMetadataEntity)) {
    const {
      pk: _trash1,
      sk: _trash2,
      gsi_searchDraftMetadata_orderByUpdatedAt_pk: _trash3,
      gsi_searchDraftMetadata_orderByUpdatedAt_sk: _trash4,
      ...itemMetadata
    } = itemMetadataEntity;

    return itemMetadata;
  }

  const {
    pk: _trash1,
    sk: _trash2,
    gsi_searchMetadata_orderByPublishedAt_pk: _trash3,
    gsi_serachMetadata_orderByPublishedAt_sk: _trash4,
    gsi_searchMetadata_orderByViewCount_pk: _trash5,
    gsi_searchMetadata_orderByViewCount_sk: _trash6,
    ...itemMetadata
  } = itemMetadataEntity;

  return itemMetadata;
};

/**
 * 対象メタデータEntityが下書き状態かチェックする
 * @param entity 対象メタデータEntity
 * @returns true:下書き状態, false:公開状態
 */
const isDraftItemMetadataEntity = <T extends ItemType>(
  entity: ItemMetadataEntity<T>
): entity is DraftItemMetadataEntity<T> => {
  return entity.itemState === 'draft';
};
