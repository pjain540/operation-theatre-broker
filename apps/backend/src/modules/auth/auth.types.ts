
import { UserRole } from "../users/user.types";

export interface JwtPayload {
    userId: string;
    roles: UserRole[];
    iat?: number;
    exp?: number;
    iss?: string;
}
