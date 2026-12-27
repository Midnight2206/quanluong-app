import express from "express";
import { authRouter } from "../modules/auth/auth.routes.js";
import { jobTitlesRouter } from "../modules/job-titles/job-titles.routes.js";
import { registrationsRouter } from "../modules/registrations/registrations.routes.js";
import { typesRouter } from "../modules/types/types.routes.js";
import { unitLevelMetadataRouter } from "../modules/unit-level-metadata/unit-level-metadata.routes.js";
import { unitLevelPermissionCapsRouter } from "../modules/unit-level-permission-caps/unit-level-permission-caps.routes.js";
import { unitsRouter } from "../modules/units/units.routes.js";
import { usersRouter } from "../modules/users/users.routes.js";
import { permissionsRouter } from "../modules/permissions/permissions.routes.js";
import { lttpRouter } from "../modules/lttp/lttp.routes.js";
import { midnightSecretRouter } from "../modules/midnight-secret/midnight-secret.routes.js";
import { mealAllowanceRatesRouter } from "../modules/meal-allowance-rates/meal-allowance-rates.routes.js";
import { mealRosterRouter } from "../modules/meal-roster/meal-roster.routes.js";
import { kitchenBooksRouter } from "../modules/kitchen-books/kitchen-books.routes.js";
import { chatRouter } from "../modules/chat/chat.routes.js";
import { chungTuQuyetToanRouter } from "../modules/chung-tu-quyet-toan/chung-tu-quyet-toan.routes.js";
import { documentDevRouter } from "../modules/document-dev/document-dev.routes.js";
import { systemBackupRouter } from "../modules/system-backup/system-backup.routes.js";
import { systemInfraRouter } from "../modules/system-infra/system-infra.routes.js";
import { lttpSupplierRouter } from "../modules/lttp-supplier/lttp-supplier.routes.js";
import { baProfilesRouter } from "../modules/ba-profiles/ba-profiles.routes.js";
import { auditLogsRouter } from "../modules/audit-logs/audit-logs.routes.js";
import { notificationsRouter } from "../modules/notifications/notifications.routes.js";
import { dshInternalRouter } from "../modules/ai-gateway/tools.routes.js";
import { respondSuccess } from "../shared/utils/responders.js";

const router = express.Router();

router.use("/internal/dsh", dshInternalRouter);

router.get("/health", (_req, res) => {
  return respondSuccess(res, {
    message: "Backend is healthy",
    data: {
      status: "ok",
    },
  });
});

router.use("/auth", authRouter);
router.use("/job-titles", jobTitlesRouter);
router.use("/registrations", registrationsRouter);
router.use("/types", typesRouter);
router.use("/unit-level-metadata", unitLevelMetadataRouter);
router.use("/unit-level-permission-caps", unitLevelPermissionCapsRouter);
router.use("/units", unitsRouter);
router.use("/users", usersRouter);
router.use("/permissions", permissionsRouter);
router.use("/lttp", lttpRouter);
router.use("/midnight-secret", midnightSecretRouter);
router.use("/meal-allowance-rates", mealAllowanceRatesRouter);
router.use("/meal-roster", mealRosterRouter);
router.use("/kitchen-books", kitchenBooksRouter);
router.use("/chat", chatRouter);
router.use("/chungtuquyettoan", chungTuQuyetToanRouter);
router.use("/document-dev", documentDevRouter);
router.use("/system-backup", systemBackupRouter);
router.use("/system-infra", systemInfraRouter);
router.use("/lttp-supplier", lttpSupplierRouter);
router.use("/ba", baProfilesRouter);
router.use("/audit-logs", auditLogsRouter);
router.use("/notifications", notificationsRouter);
/** Cùng handler — tương thích client/clone cũ gọi `/api/lrtp/*` sau khi đã deploy code mới. */
router.use("/lrtp", lttpRouter);

export { router };
