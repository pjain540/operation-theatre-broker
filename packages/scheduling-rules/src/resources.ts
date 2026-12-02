import { ResourceAssignments, ResourceSpec } from "./types";

/**
 * Extracts unique resource IDs from a booking's four role assignments.
 * Handles "double-hat" cases (e.g. a surgeon who is also the anaesthetist)
 * so the same person/resource is never double-counted or double-locked.
 */
export const getUniqueResourceIds = (
    assignments: ResourceAssignments
): string[] => {
    const ids = [
        assignments.theatreId,
        assignments.surgeonId,
        assignments.anaesthetistId,
        assignments.equipmentKitId
    ];
    return Array.from(new Set(ids));
};

/**
 * Checks whether a booking uses a given resource ID in any of its four roles.
 */
export const bookingUsesResource = (
    assignments: ResourceAssignments,
    resourceId: string
): boolean => {
    return (
        assignments.theatreId === resourceId ||
        assignments.surgeonId === resourceId ||
        assignments.anaesthetistId === resourceId ||
        assignments.equipmentKitId === resourceId
    );
};

/**
 * Returns the deduplicated ResourceSpec list for a booking's assignments.
 */
export const getUniqueAssignedResources = (
    assignments: ResourceAssignments,
    resourceMap: ReadonlyMap<string, ResourceSpec>
): ResourceSpec[] => {
    const uniqueIds = getUniqueResourceIds(assignments);
    const result: ResourceSpec[] = [];

    for (const id of uniqueIds) {
        const spec = resourceMap.get(id);
        if (spec) {
            result.push(spec);
        }
    }

    return result;
};
