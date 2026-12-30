-- Additive: thủ kho đơn vị cấp 1 theo tháng + Profile 1:1 cho mọi user.
-- Không DROP, không DELETE.

CREATE TABLE `LttpWarehouseStorekeeperTerm` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `userId` INTEGER NOT NULL,
  `unitId` INTEGER NOT NULL,
  `startDate` DATE NOT NULL,
  `endDate` DATE NULL,
  `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` DATETIME(3) NOT NULL,
  INDEX `LttpWarehouseStorekeeperTerm_unitId_startDate_idx`(`unitId`, `startDate`),
  INDEX `LttpWarehouseStorekeeperTerm_userId_startDate_idx`(`userId`, `startDate`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `LttpWarehouseStorekeeperTerm`
  ADD CONSTRAINT `LttpWarehouseStorekeeperTerm_userId_fkey`
    FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `LttpWarehouseStorekeeperTerm_unitId_fkey`
    FOREIGN KEY (`unitId`) REFERENCES `Unit`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- User chưa có Profile: tạo hồ sơ với họ tên = username.
INSERT INTO `Profile` (`userId`, `fullName`, `createdAt`, `updatedAt`)
SELECT
  u.`id`,
  u.`username`,
  CURRENT_TIMESTAMP(3),
  CURRENT_TIMESTAMP(3)
FROM `User` u
WHERE NOT EXISTS (
  SELECT 1 FROM `Profile` p WHERE p.`userId` = u.`id`
);
