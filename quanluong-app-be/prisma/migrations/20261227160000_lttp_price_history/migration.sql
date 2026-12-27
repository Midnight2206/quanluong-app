-- Additive only: new history table. Existing price tables, slips, and amounts are not rewritten.

CREATE TABLE `LttpCommodityPriceHistory` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `commodityId` INTEGER NOT NULL,
    `unitPrice` DECIMAL(18, 2) NOT NULL,
    `tgsxPrice` DECIMAL(18, 2) NULL,
    `partnerUnitPrice` DECIMAL(18, 2) NULL,
    `effectiveDate` DATE NOT NULL,
    `changedByUserId` INTEGER NULL,
    `source` VARCHAR(32) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `LttpCommodityPriceHistory_commodityId_effectiveDate_idx`(`commodityId`, `effectiveDate`),
    INDEX `LttpCommodityPriceHistory_changedByUserId_idx`(`changedByUserId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `LttpCommodityPriceHistory`
  ADD CONSTRAINT `LttpCommodityPriceHistory_commodityId_fkey`
  FOREIGN KEY (`commodityId`) REFERENCES `LrtpCommodity`(`id`)
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `LttpCommodityPriceHistory`
  ADD CONSTRAINT `LttpCommodityPriceHistory_changedByUserId_fkey`
  FOREIGN KEY (`changedByUserId`) REFERENCES `User`(`id`)
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Initial row per item, dated before every existing slip and price table, so date lookup never misses.
INSERT INTO `LttpCommodityPriceHistory`
  (`commodityId`, `unitPrice`, `tgsxPrice`, `partnerUnitPrice`, `effectiveDate`, `changedByUserId`, `source`, `createdAt`)
SELECT
  earliest.commodityId,
  earliest.unitPrice,
  earliest.tgsxPrice,
  earliest.partnerUnitPrice,
  '1970-01-01',
  NULL,
  'backfill-initial',
  CURRENT_TIMESTAMP(3)
FROM (
  SELECT r.commodityId, r.unitPrice, r.tgsxPrice, r.partnerUnitPrice
  FROM `LrtpPriceRow` r
  INNER JOIN `LrtpPriceTable` t ON t.id = r.priceTableId
  INNER JOIN (
    SELECT r2.commodityId, MIN(t2.effectiveDate) AS firstDate
    FROM `LrtpPriceRow` r2
    INNER JOIN `LrtpPriceTable` t2 ON t2.id = r2.priceTableId
    GROUP BY r2.commodityId
  ) firsts ON firsts.commodityId = r.commodityId AND firsts.firstDate = t.effectiveDate
  INNER JOIN (
    SELECT r3.commodityId, t3.effectiveDate, MIN(r3.id) AS firstRowId
    FROM `LrtpPriceRow` r3
    INNER JOIN `LrtpPriceTable` t3 ON t3.id = r3.priceTableId
    GROUP BY r3.commodityId, t3.effectiveDate
  ) pick ON pick.firstRowId = r.id
) earliest
WHERE NOT EXISTS (
  SELECT 1 FROM `LttpCommodityPriceHistory` h
  WHERE h.commodityId = earliest.commodityId AND h.source = 'backfill-initial'
);

-- Copy every existing dated price row. Idempotent on (commodity, date, source).
INSERT INTO `LttpCommodityPriceHistory`
  (`commodityId`, `unitPrice`, `tgsxPrice`, `partnerUnitPrice`, `effectiveDate`, `changedByUserId`, `source`, `createdAt`)
SELECT
  r.commodityId,
  r.unitPrice,
  r.tgsxPrice,
  r.partnerUnitPrice,
  t.effectiveDate,
  NULL,
  'backfill',
  CURRENT_TIMESTAMP(3)
FROM `LrtpPriceRow` r
INNER JOIN `LrtpPriceTable` t ON t.id = r.priceTableId
WHERE NOT EXISTS (
  SELECT 1 FROM `LttpCommodityPriceHistory` h
  WHERE h.commodityId = r.commodityId
    AND h.effectiveDate = t.effectiveDate
    AND h.source = 'backfill'
    AND h.unitPrice = r.unitPrice
);
