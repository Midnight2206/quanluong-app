-- Additive: lịch sử đơn vị theo tháng + type hệ thống NVQL.
-- Không xóa LttpRecipientUnitDefaultUser, không đụng cột address.

CREATE TABLE `UserUnitTerm` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `unitId` INTEGER NOT NULL,
  `effectiveDate` DATE NOT NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  UNIQUE INDEX `UserUnitTerm_userId_effectiveDate_key`(`userId`, `effectiveDate`),
  INDEX `UserUnitTerm_unitId_effectiveDate_idx`(`unitId`, `effectiveDate`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `UserUnitTerm`
  ADD CONSTRAINT `UserUnitTerm_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `UserUnitTerm_unitId_fkey`
    FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Mốc gốc: ngày 01 tháng tạo tài khoản, cho mọi user đang có unitId.
INSERT INTO `UserUnitTerm` (`userId`, `unitId`, `effectiveDate`, `createdAt`, `updatedAt`)
SELECT
  u.`id`,
  u.`unitId`,
  STR_TO_DATE(DATE_FORMAT(u.`createdAt`, '%Y-%m-01'), '%Y-%m-%d'),
  CURRENT_TIMESTAMP(3),
  CURRENT_TIMESTAMP(3)
FROM `User` u
WHERE u.`unitId` IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM `UserUnitTerm` t
    WHERE t.`userId` = u.`id`
      AND t.`effectiveDate` = STR_TO_DATE(DATE_FORMAT(u.`createdAt`, '%Y-%m-01'), '%Y-%m-%d')
  );

INSERT INTO `Type` (`name`, `description`, `isSystem`, `createdAt`, `updatedAt`)
SELECT 'nvql', 'Nhân viên quân lương đơn vị cấp 2.', 1, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `Type` WHERE `name` = 'nvql');

-- Đồng bộ User.unitId với đơn vị hiệu lực tháng hiện tại (Asia/Saigon).
UPDATE `User` u
INNER JOIN (
  SELECT t.`userId`, t.`unitId`
  FROM `UserUnitTerm` t
  INNER JOIN (
    SELECT `userId`, MAX(`effectiveDate`) AS `effectiveDate`
    FROM `UserUnitTerm`
    WHERE `effectiveDate` <= STR_TO_DATE(DATE_FORMAT(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+07:00'), '%Y-%m-01'), '%Y-%m-%d')
    GROUP BY `userId`
  ) latest ON latest.`userId` = t.`userId` AND latest.`effectiveDate` = t.`effectiveDate`
) cur ON cur.`userId` = u.`id`
SET u.`unitId` = cur.`unitId`
WHERE u.`unitId` IS NULL OR u.`unitId` <> cur.`unitId`;
