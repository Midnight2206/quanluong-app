-- Additive backfill only. Existing non-null history prices, price tables, slips, and slip amounts stay unchanged.
-- Columns unitPrice / tgsxPrice / partnerUnitPrice already exist on LttpCommodityPriceHistory.

UPDATE `LttpCommodityPriceHistory` h
INNER JOIN `LrtpCommodity` c ON c.id = h.commodityId
INNER JOIN `LrtpPriceTable` t
  ON t.unitId = c.unitId
 AND t.effectiveDate = h.effectiveDate
INNER JOIN `LrtpPriceRow` r
  ON r.priceTableId = t.id
 AND r.commodityId = h.commodityId
SET
  h.tgsxPrice = IF(h.tgsxPrice IS NULL, r.tgsxPrice, h.tgsxPrice),
  h.partnerUnitPrice = IF(h.partnerUnitPrice IS NULL, r.partnerUnitPrice, h.partnerUnitPrice)
WHERE (h.tgsxPrice IS NULL AND r.tgsxPrice IS NOT NULL)
   OR (h.partnerUnitPrice IS NULL AND r.partnerUnitPrice IS NOT NULL);
