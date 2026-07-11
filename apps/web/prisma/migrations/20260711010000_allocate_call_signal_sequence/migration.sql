-- Allocate signaling sequence numbers in PostgreSQL so concurrent ICE candidates
-- cannot select and insert the same value.
CREATE SEQUENCE "CallSignal_sequence_seq";

SELECT setval(
  '"CallSignal_sequence_seq"',
  COALESCE((SELECT MAX("sequence") + 1 FROM "CallSignal"), 1),
  false
);

ALTER SEQUENCE "CallSignal_sequence_seq" OWNED BY "CallSignal"."sequence";

ALTER TABLE "CallSignal"
ALTER COLUMN "sequence" SET DEFAULT nextval('"CallSignal_sequence_seq"');
