import { expectedVersionDto, uuidDto } from "#core/http/dto";
import { LocationPositionBaseSchema } from "#src/modules/locations/domain/dto/BaseLocationMapDto";
import { RequestLocationItemParamsSchema } from "#src/modules/locations/domain/dto/RequestLocationDto";

/** The positions of one view, of every place the viewer reads. */
export const RequestLocationPositionsQuerySchema = LocationPositionBaseSchema.pick({ view: true });

export const RequestLocationMarkerParamsSchema = RequestLocationItemParamsSchema.extend({
  markerId: uuidDto,
});

/** Removing a marker names the version it was seen in. */
export const DeleteLocationMarkerSchema = expectedVersionDto;
