
import { UserRole } from "../modules/users/user.types";

declare global {
    namespace Express {
        interface Request {
            user?: {
                userId: string;
                roles: UserRole[];
                isAdmin: boolean;
            };
        }
    }
}

export { };
