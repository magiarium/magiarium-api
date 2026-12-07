import {
  DateTimeString,
  ItemId,
  ItemMetadata,
  ItemType,
  MemberId,
  MemberMessage,
  MemberProfile,
  MessageId,
} from '@magiarium/structure';
import { ZeroPadNumber } from './common';

/**
 * アイテム統計情報Entity
 */
export type ItemStatisticsEntity<T extends ItemType = ItemType> = {
  pk: `ITEM#${ItemId}#${T}`;

  /** ラベル(SK) */
  sk: `STATISTICS`;

  /** アイテムID */
  itemId: ItemId;

  /** アイテム種別 */
  itemType: T;

  /** ビューカウント */
  viewCount: number;

  // 統計データ全件取得用
  gsi_getStatistics_pk: `STATISTICS`;
};

/**
 * アイテムメタデータEntity
 */
export type ItemMetadataEntity<T extends ItemType = ItemType> =
  PublicItemMetadataEntity<T> | DraftItemMetadataEntity<T>;

/**
 * 公開済みアイテムメタデータEntity
 */
export type PublicItemMetadataEntity<T extends ItemType = ItemType> =
  ItemMetadata<T> & {
    /** アイテムID(PK) */
    pk: `ITEM#${ItemId}#${T}`;

    /** ラベル(SK) */
    sk: `METADATA`;

    // メタデータ検索用(公開日順)
    gsi_searchMetadata_orderByPublishedAt_pk: `ITEMTYPE#${T}`;
    gsi_serachMetadata_orderByPublishedAt_sk: `PUBLISHED_AT#${DateTimeString}`;

    // メタデータ検索用(閲覧数順)
    gsi_searchMetadata_orderByViewCount_pk: `ITEMTYPE#${T}`;
    gsi_searchMetadata_orderByViewCount_sk: `VIEWCOUNTD#${ZeroPadNumber}`;
  };

/**
 * 下書きアイテムメタデータEntity
 */
export type DraftItemMetadataEntity<T extends ItemType = ItemType> =
  ItemMetadata<T> & {
    /** アイテムID(PK) */
    pk: `ITEM#${ItemId}#${T}`;

    /** ラベル(SK) */
    sk: `METADATA#DRAFT`;

    // 下書きメタデータ検索用
    gsi_searchDraftMetadata_orderByUpdatedAt_pk: `ITEMTYPE#${T}`;
    gsi_searchDraftMetadata_orderByUpdatedAt_sk: `UPDATED_AT#${DateTimeString}`;
  };

/**
 * メンバープロフィールEntity
 */
export type MemberProfileEntity = MemberProfile & {
  pk: `MEMBER#${MemberId}`;

  sk: `PROFILE`;

  gsi_getMemberProfile_pk: 'MEMBER#PROFILE';
};

/**
 * メンバーメッセージEntity
 */
export type MemberMessageEntity = MemberMessage & {
  pk: `MEMBER#${MemberId}`;

  sk: `MESSAGE#${MessageId}`;

  gsi_searchMemberMessage_orderByPostAt_pk: `MEMBER#${MemberId}`;
  gsi_searchMemberMessage_orderByPostAt_sk: `POST_AT#${DateTimeString}`;
};
