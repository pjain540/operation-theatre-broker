
import { UserRole } from "../modules/users/user.types";
import { Permission } from "../modules/permissions/permission.types";

declare global {
    namespace Express {
        interface Request {
            user?: {
                userId: string;
                roles: UserRole[];
                isAdmin: boolean;
                permissions: Permission[];
            };
        }
    }
}

export { };
