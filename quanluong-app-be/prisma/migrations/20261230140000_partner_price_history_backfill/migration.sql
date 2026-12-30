-- Additive backfill only. Existing non-null history partner prices, LTTP/TGSX amounts,
-- partner tables, slips, and slip snapshots stay unchanged. Safe to run more than once.

-- Partner-table dates with no history row: insert a snapshot that keeps the LTTP/TGSX
-- prices already in effect that day, and copies the partner price from the partner table.
INSERT INTO `LttpCommodityPriceHistory`
  (`commodityId`, `unitPrice`, `tgsxPrice`, `partnerUnitPrice`, `effectiveDate`, `changedByUserId`, `source`, `createdAt`)
SELECT
  r.commodityId,
  winner.unitPrice,
  winner.tgsxPrice,
  r.partnerUnitPrice,
  t.effectiveDate,
  NULL,
  'backfill-partner',
  CURRENT_TIMESTAMP(3)
FROM `LttpPartnerPriceRow` r
INNER JOIN `LttpPartnerPriceTable` t ON t.id = r.priceTableId
INNER JOIN `LttpCommodityPriceHistory` winner
  ON winner.id = (
    SELECT h.id
    FROM `LttpCommodityPriceHistory` h
    WHERE h.commodityId = r.commodityId
      AND h.effectiveDate <= t.effectiveDate
    ORDER BY h.effectiveDate DESC, h.createdAt DESC, h.id DESC
    LIMIT 1
  )
WHERE r.partnerUnitPrice IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM `LttpCommodityPriceHistory` existing
    WHERE existing.commodityId = r.commodityId
      AND existing.effectiveDate = t.effectiveDate
  );

-- Fill null partner prices on existing history rows from the partner table in effect that day.
UPDATE `LttpCommodityPriceHistory` h
INNER JOIN `LrtpCommodity` c ON c.id = h.commodityId
INNER JOIN `LttpPartnerPriceTable` t
  ON t.id = (
    SELECT t2.id
    FROM `LttpPartnerPriceTable` t2
    WHERE t2.unitId = c.unitId
      AND t2.effectiveDate <= h.effectiveDate
    ORDER BY t2.effectiveDate DESC
    LIMIT 1
  )
INNER JOIN `LttpPartnerPriceRow` r
  ON r.priceTableId = t.id
 AND r.commodityId = h.commodityId
SET h.partnerUnitPrice = r.partnerUnitPrice
WHERE h.partnerUnitPrice IS NULL
  AND r.partnerUnitPrice IS NOT NULL;
