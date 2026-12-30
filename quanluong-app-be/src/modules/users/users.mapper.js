function mapUser(user) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    username: user.username,
    email: user.email,
    isActive: user.isActive,
    registrationStatus: user.registrationStatus,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    type: user.type
      ? {
          id: user.type.id,
          name: user.type.name,
          description: user.type.description,
        }
      : null,
    unit: user.unit
      ? {
          id: user.unit.id,
          name: user.unit.name,
          description: user.unit.description,
          depth: user.unit.depth,
        }
      : null,
    assignedUnit: user.assignedUnit
      ? {
          id: user.assignedUnit.id,
          name: user.assignedUnit.name,
          description: user.assignedUnit.description,
        }
      : null,
    jobTitle: user.jobTitle
      ? {
          id: user.jobTitle.id,
          name: user.jobTitle.name,
          unitId: user.jobTitle.unitId,
        }
      : null,
    profile: user.profile
      ? {
          id: user.profile.id,
          fullName: user.profile.fullName,
          birthday: user.profile.birthday,
          avatarUrl: user.profile.avatarUrl,
          signatureUrl: user.profile.signatureUrl ?? null,
          description: user.profile.description,
          jobTitle: user.profile.jobTitle,
          rankFull: user.profile.rankFull ?? null,
          rankAbbr: user.profile.rankAbbr ?? null,
          department: user.profile.department ?? null,
          phoneNumber: user.profile.phoneNumber,
          address: user.profile.address,
          donViCapTren: user.profile.donViCapTren ?? null,
          donVi: user.profile.donVi ?? null,
        }
      : null,
    unitTerms: Array.isArray(user.userUnitTerms)
      ? user.userUnitTerms.map((term) => ({
          id: term.id,
          unitId: term.unitId,
          unitName: term.unit?.name ?? null,
          effectiveDate:
            term.effectiveDate instanceof Date
              ? term.effectiveDate.toISOString().slice(0, 10)
              : String(term.effectiveDate ?? "").slice(0, 10),
        }))
      : [],
    nvqlTerms: Array.isArray(user.nvqlTerms)
      ? user.nvqlTerms.map((term) => ({
          id: term.id,
          unitId: term.unitId,
          unitName: term.unit?.name ?? null,
          startDate:
            term.startDate instanceof Date
              ? term.startDate.toISOString().slice(0, 10)
              : String(term.startDate ?? "").slice(0, 10),
          endDate:
            term.endDate == null
              ? null
              : term.endDate instanceof Date
                ? term.endDate.toISOString().slice(0, 10)
                : String(term.endDate).slice(0, 10),
        }))
      : [],
  };
}

export { mapUser };
