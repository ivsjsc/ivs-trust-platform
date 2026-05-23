# QR Printing Workflow

Phase 3 introduces the official admin-controlled QR printing domain.

## Domain

- `PrintTemplate`: reusable label or manifest layout definition.
- `PrinterDevice`: registered print output device or provider record.
- `PrintJob`: admin print workflow for one QR batch.
- `PrintJobItem`: link between a print job and each QR code.
- `PrintExportFile`: generated export artifact metadata.

## Print Job Lifecycle

Happy path:

`DRAFT -> SUBMITTED -> APPROVED -> EXPORTING -> EXPORTED -> PRINTING -> PRINTED -> ACTIVATION_PENDING -> ACTIVATED`

Exception paths:

- `SUBMITTED -> CANCELLED`
- `APPROVED -> CANCELLED`
- `EXPORTING -> FAILED`
- `PRINTING -> FAILED`
- `PRINTED -> VOIDED`
- `ACTIVATION_PENDING -> VOIDED`

## QR Status Mapping

- Exported print jobs move eligible QR codes to `PENDING_PRINT`.
- Printed print jobs move eligible QR codes to `PRINTED`.
- Activated print jobs move eligible QR codes to `ACTIVATED`.

The implementation must not expose QR secrets such as `qrToken`, `signature`, `hmacKid`, or `productHash`.

## Print Job Creation Preconditions

Creating a print job must reject a QR batch when:

- the QR batch is not an approved/generated batch in the current workflow;
- the batch or related QR codes are already `VOIDED`, `LOCKED`, `RECALLED`, `EXPIRED`, or an equivalent invalid state;
- the batch has no QR codes;
- the requested print quantity does not match the eligible QR code count, unless a later approved business rule explicitly allows partial printing.

When accepted, the print job creates one `PrintJobItem` per eligible QR code.

## Foundation Scope

This phase foundation adds schema, migration, lifecycle rules, a mock export generator, sanitized response helpers, CORS configuration, and documentation skeletons. It does not integrate real printer, PDF/image rendering, blockchain, VNeID, banking, PSP, logistics, or external storage providers.
