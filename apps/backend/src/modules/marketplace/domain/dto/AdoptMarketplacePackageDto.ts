import { z } from "zod";

import { uuidDto } from "#core/http/dto";

/** Adopts a content package into the campaign: an import of the package's listed version. */
export const AdoptMarketplacePackageSchema = z.strictObject({ packageId: uuidDto });

export type AdoptMarketplacePackageDto = z.infer<typeof AdoptMarketplacePackageSchema>;
