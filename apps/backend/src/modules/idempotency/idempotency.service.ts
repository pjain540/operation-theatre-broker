
import { ClientSession, Types } from "mongoose";

import Idempotency, {
    IdempotencyStatus
} from "./models/Idempotency.model";

import { ApiError } from "../../utils/ApiError";

interface IdempotencyInput {
    userId: string;
    key: string;
    requestHash: string;
}

interface CompletedResponse {
    responseStatus: number;
    responseBody: Record<string, unknown>;
}

// Find an existing request belonging to the same user.
export const findIdempotencyRecord = async (
    userId: string,
    key: string,
    session?: ClientSession
) => {
    let query = Idempotency.findOne({
        userId: new Types.ObjectId(userId),
        key
    });

    if (session) {
        query = query.session(session);
    }

    return query;
};

// Check whether the same key was used with a different body.
export const validateIdempotencyRecord = (
    existingRecord: {
        requestHash: string;
        status: IdempotencyStatus;
    },
    requestHash: string
): void => {
    if (existingRecord.requestHash !== requestHash) {
        throw new ApiError(
            409,
            "Idempotency-Key was already used with a different request body"
        );
    }

    if (existingRecord.status === IdempotencyStatus.PROCESSING) {
        throw new ApiError(
            409,
            "A request with this Idempotency-Key is currently processing"
        );
    }
};

// Create a new idempotency record inside the caller's transaction.
export const createIdempotencyRecord = async (
    input: IdempotencyInput,
    session: ClientSession
) => {
    const [record] = await Idempotency.create(
        [
            {
                userId: new Types.ObjectId(input.userId),
                key: input.key,
                requestHash: input.requestHash,
                status: IdempotencyStatus.PROCESSING
            }
        ],
        { session }
    );

    return record;
};

// Store the response before the transaction commits.
export const completeIdempotencyRecord = async (
    recordId: Types.ObjectId,
    response: CompletedResponse,
    session: ClientSession
): Promise<void> => {
    const result = await Idempotency.updateOne(
        {
            _id: recordId,
            status: IdempotencyStatus.PROCESSING
        },
        {
            $set: {
                status: IdempotencyStatus.COMPLETED,
                responseStatus: response.responseStatus,
                responseBody: response.responseBody
            }
        },
        { session }
    );

    if (result.modifiedCount !== 1) {
        throw new ApiError(
            409,
            "Unable to complete the idempotency record"
        );
    }
};
