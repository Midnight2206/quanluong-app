-- Additive: lịch sử vai trò NVQL theo tháng và đơn vị cấp 2.
-- Không DROP, không DELETE, không sửa bảng UserUnitTerm.

CREATE TABLE `NvqlTerm` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `unitId` INTEGER NOT NULL,
  `startDate` DATE NOT NULL,
  `endDate` DATE NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `NvqlTerm_unitId_startDate_idx`(`unitId`, `startDate`),
  INDEX `NvqlTerm_userId_startDate_idx`(`userId`, `startDate`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `NvqlTerm`
  ADD CONSTRAINT `NvqlTerm_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `NvqlTerm_unitId_fkey`
    FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: user đang type nvql, dựng nhiệm kỳ từ UserUnitTerm (đơn vị cấp 2).
-- Mốc kết thúc = tháng liền trước mốc UserUnitTerm kế tiếp; mốc cuối để mở (endDate NULL).
INSERT INTO `NvqlTerm` (`userId`, `unitId`, `startDate`, `endDate`, `createdAt`, `updatedAt`)
SELECT
  t.`userId`,
  t.`unitId`,
  t.`effectiveDate`,
  CASE
    WHEN nxt.`nextDate` IS NULL THEN NULL
    ELSE DATE_SUB(nxt.`nextDate`, INTERVAL 1 MONTH)
  END,
  CURRENT_TIMESTAMP(3),
  CURRENT_TIMESTAMP(3)
FROM `UserUnitTerm` t
INNER JOIN `User` u ON u.`id` = t.`userId`
INNER JOIN `Type` ty ON ty.`id` = u.`typeId` AND ty.`name` = 'nvql'
INNER JOIN `Unit` un ON un.`id` = t.`unitId` AND un.`depth` = 1
LEFT JOIN (
  SELECT
    t1.`id` AS `termId`,
    MIN(t2.`effectiveDate`) AS `nextDate`
  FROM `UserUnitTerm` t1
  INNER JOIN `UserUnitTerm` t2
    ON t2.`userId` = t1.`userId`
    AND t2.`effectiveDate` > t1.`effectiveDate`
  GROUP BY t1.`id`
) nxt ON nxt.`termId` = t.`id`
WHERE u.`deletedAt` IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM `NvqlTerm` n
    WHERE n.`userId` = t.`userId`
      AND n.`unitId` = t.`unitId`
      AND n.`startDate` = t.`effectiveDate`
  );

-- NVQL hiện tại chưa có UserUnitTerm: mốc gốc 2000-01-01 theo User.unitId cấp 2.
INSERT INTO `NvqlTerm` (`userId`, `unitId`, `startDate`, `endDate`, `createdAt`, `updatedAt`)
SELECT
  u.`id`,
  u.`unitId`,
  '2000-01-01',
  NULL,
  CURRENT_TIMESTAMP(3),
  CURRENT_TIMESTAMP(3)
FROM `User` u
INNER JOIN `Type` ty ON ty.`id` = u.`typeId` AND ty.`name` = 'nvql'
INNER JOIN `Unit` un ON un.`id` = u.`unitId` AND un.`depth` = 1
WHERE u.`deletedAt` IS NULL
  AND u.`unitId` IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `UserUnitTerm` t WHERE t.`userId` = u.`id`
  )
  AND NOT EXISTS (
    SELECT 1 FROM `NvqlTerm` n WHERE n.`userId` = u.`id`
  );
