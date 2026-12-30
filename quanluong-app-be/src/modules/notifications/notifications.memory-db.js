function createMemoryDb(seed = {}) {
  const state = {
    notifications: [...(seed.notifications || [])],
    users: [...(seed.users || [])],
    days: [...(seed.days || [])],
    receipts: [...(seed.receipts || [])],
    issues: [...(seed.issues || [])],
    nextId: seed.nextId || 1,
  };

  function matchWhere(row, where = {}) {
    if (where.recipientUserId != null && row.recipientUserId !== where.recipientUserId) return false;
    if (where.id != null && typeof where.id === "number" && row.id !== where.id) return false;
    if (where.id?.lt != null && !(row.id < where.id.lt)) return false;
    if (where.readAt === null && row.readAt != null) return false;
    if (where.unitId != null && typeof where.unitId === "number" && row.unitId !== where.unitId) return false;
    if (where.dedupeKey?.in && !where.dedupeKey.in.includes(row.dedupeKey)) return false;
    if (where.unitId_ledgerDate) {
      return (
        row.unitId === where.unitId_ledgerDate.unitId &&
        String(row.ledgerDate).slice(0, 10) === String(where.unitId_ledgerDate.ledgerDate).slice(0, 10)
      );
    }
    return true;
  }

  const notification = {
    async findMany({ where, orderBy, take } = {}) {
      let rows = state.notifications.filter((row) => matchWhere(row, where));
      rows = rows.sort((a, b) => b.id - a.id);
      if (take) rows = rows.slice(0, take);
      return rows.map((row) => ({ ...row }));
    },
    async findFirst({ where } = {}) {
      const row = state.notifications.find((item) => matchWhere(item, where));
      return row ? { ...row } : null;
    },
    async findUnique({ where } = {}) {
      const key = where.recipientUserId_dedupeKey;
      if (!key) return null;
      const row = state.notifications.find(
        (item) => item.recipientUserId === key.recipientUserId && item.dedupeKey === key.dedupeKey,
      );
      return row ? { ...row } : null;
    },
    async create({ data }) {
      if (data.dedupeKey) {
        const clash = state.notifications.find(
          (item) => item.recipientUserId === data.recipientUserId && item.dedupeKey === data.dedupeKey,
        );
        if (clash) {
          const error = new Error("Unique constraint");
          error.code = "P2002";
          throw error;
        }
      }
      const row = {
        id: state.nextId++,
        readAt: null,
        createdAt: new Date(),
        actorUserId: null,
        unitId: null,
        href: null,
        dedupeKey: null,
        ...data,
      };
      state.notifications.push(row);
      return { ...row };
    },
    async update({ where, data }) {
      const row = state.notifications.find((item) => item.id === where.id);
      Object.assign(row, data);
      return { ...row };
    },
    async updateMany({ where, data }) {
      let count = 0;
      for (const row of state.notifications) {
        if (!matchWhere(row, where)) continue;
        Object.assign(row, data);
        count += 1;
      }
      return { count };
    },
    async count({ where } = {}) {
      return state.notifications.filter((row) => matchWhere(row, where)).length;
    },
    async deleteMany({ where } = {}) {
      const before = state.notifications.length;
      state.notifications = state.notifications.filter((row) => !matchWhere(row, where));
      return { count: before - state.notifications.length };
    },
  };

  const user = {
    async findMany({ where } = {}) {
      return state.users.filter((row) => {
        if (where?.unitId != null && typeof where.unitId === "number" && row.unitId !== where.unitId) {
          return false;
        }
        if (where?.unitId?.in && !where.unitId.in.includes(row.unitId)) return false;
        if (where?.id?.in && !where.id.in.includes(row.id)) return false;
        if (where?.deletedAt === null && row.deletedAt) return false;
        if (where?.isActive === true && row.isActive === false) return false;
        if (where?.registrationStatus && row.registrationStatus !== where.registrationStatus) return false;
        return true;
      });
    },
    async findFirst({ where } = {}) {
      const rows = await this.findMany({ where });
      if (where?.type?.name) {
        return rows.find((row) => row.type?.name === where.type.name) || null;
      }
      return rows[0] || null;
    },
  };

  return {
    state,
    notification,
    user,
    kitchenLedgerDay: {
      async findUnique({ where }) {
        const key = where.unitId_ledgerDate;
        return (
          state.days.find(
            (row) =>
              row.unitId === key.unitId &&
              String(row.ledgerDate).slice(0, 10) === String(key.ledgerDate).slice(0, 10),
          ) || null
        );
      },
    },
    kitchenReceiptSlip: {
      async findUnique({ where }) {
        const key = where.unitId_receiptDate;
        return (
          state.receipts.find(
            (row) =>
              row.unitId === key.unitId &&
              String(row.receiptDate).slice(0, 10) === String(key.receiptDate).slice(0, 10),
          ) || null
        );
      },
    },
    kitchenIssueSlip: {
      async findUnique({ where }) {
        const key = where.unitId_issueDate;
        return (
          state.issues.find(
            (row) =>
              row.unitId === key.unitId &&
              String(row.issueDate).slice(0, 10) === String(key.issueDate).slice(0, 10),
          ) || null
        );
      },
    },
  };
}

export { createMemoryDb };
