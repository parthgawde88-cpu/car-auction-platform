const LEGACY_ACTION_ACTOR_FALLBACK = {
  SHOWROOM_APPLICATION_SUBMITTED: { userType: "BUYER", role: "BUYER" },
  SHOWROOM_DOCUMENT_VERIFIED: {
    userType: "PLATFORM_ADMIN",
    role: "PLATFORM_ADMIN",
  },
  SHOWROOM_APPROVED: { userType: "PLATFORM_ADMIN", role: "PLATFORM_ADMIN" },
  SHOWROOM_REJECTED: { userType: "PLATFORM_ADMIN", role: "PLATFORM_ADMIN" },
};

/**
 * Resolves the actor's role snapshot from the database at the moment an event occurs.
 */
async function resolveActorSnapshot(tx, actorUserId) {
  if (!actorUserId) {
    return null;
  }

  const user = await tx.users.findUnique({
    where: { id: actorUserId },
    select: {
      full_name: true,
      user_type: true,
      showroom_members: {
        select: {
          role: true,
        },
      },
    },
  });

  if (!user) {
    return null;
  }

  const role =
    user.user_type === "STAFF" && user.showroom_members
      ? user.showroom_members.role
      : user.user_type;

  return {
    fullName: user.full_name,
    userType: user.user_type,
    role,
  };
}

/**
 * Records an activity log entry while preserving the actor's role/userType
 * at the exact time the event occurred inside details.actorSnapshot.
 */
export async function recordActivityLog(
  tx,
  {
    showroomId = null,
    actorUserId = null,
    actorSnapshot = null,
    action,
    entityType = null,
    entityId = null,
    details = {},
    createdAt = new Date(),
  }
) {
  const snapshot =
    actorSnapshot ?? (await resolveActorSnapshot(tx, actorUserId));

  const enrichedDetails = {
    ...(details && typeof details === "object" ? details : {}),
    ...(snapshot ? { actorSnapshot: snapshot } : {}),
  };

  return tx.activity_logs.create({
    data: {
      showroom_id: showroomId,
      actor_user_id: actorUserId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      details: enrichedDetails,
      created_at: createdAt,
    },
  });
}

/**
 * Serializes an activity_logs row using the immutable historical actorSnapshot
 * (or deterministic legacy action fallback if created before snapshots existed),
 * never leaking a later role promotion onto past events.
 */
export function serializeActivityLog(log) {
  const detailsObj =
    log.details && typeof log.details === "object" && !Array.isArray(log.details)
      ? log.details
      : null;

  const snapshot = detailsObj?.actorSnapshot;
  const legacyFallback = LEGACY_ACTION_ACTOR_FALLBACK[log.action] || null;

  const actorId = log.actor_user_id
    ? String(log.actor_user_id)
    : log.users
      ? String(log.users.id)
      : null;

  const hasActor = Boolean(actorId || snapshot || log.users);

  return {
    id: String(log.id),
    action: log.action,
    entityType: log.entity_type,
    entityId: log.entity_id ? String(log.entity_id) : null,
    details: log.details,
    createdAt: log.created_at,
    actor: hasActor
      ? {
          id: actorId,
          fullName: snapshot?.fullName ?? log.users?.full_name ?? null,
          userType:
            snapshot?.userType ??
            legacyFallback?.userType ??
            log.users?.user_type ??
            null,
          role:
            snapshot?.role ??
            legacyFallback?.role ??
            snapshot?.userType ??
            log.users?.user_type ??
            null,
        }
      : null,
  };
}
