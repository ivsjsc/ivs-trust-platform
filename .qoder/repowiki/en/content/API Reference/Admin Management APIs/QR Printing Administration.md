# QR Printing Administration

<cite>
**Referenced Files in This Document**
- [admin-print-jobs.controller.ts](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts)
- [admin-print-templates.controller.ts](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts)
- [admin-printer-devices.controller.ts](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts)
- [qr-printing.service.ts](file://apps/api/src/modules/qr-printing/qr-printing.service.ts)
- [print-job-lifecycle.ts](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts)
- [print-response.mapper.ts](file://apps/api/src/modules/qr-printing/print-response.mapper.ts)
- [print-export.generator.ts](file://apps/api/src/modules/qr-printing/print-export.generator.ts)
- [qr-printing.module.ts](file://apps/api/src/modules/qr-printing/qr-printing.module.ts)
- [qr-printing-workflow.md](file://docs/qr-printing-workflow.md)
- [database-schema.md](file://docs/database-schema.md)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)
10. [Appendices](#appendices)

## Introduction
This document provides comprehensive API documentation for administrative QR printing management endpoints. It covers print job management, template administration, printer device management, and printing workflow oversight. The APIs enable administrators to manage QR print jobs, create and modify print templates, configure printer devices, and monitor printing operations. The documentation includes endpoint definitions, request/response schemas, workflow diagrams, and practical administrative scenarios.

## Project Structure
The QR printing administration module is organized under the NestJS application with dedicated controllers for templates, printer devices, and print jobs. The service encapsulates business logic, lifecycle enforcement, and data sanitization. Supporting modules include export generation, response mapping, and lifecycle validation.

```mermaid
graph TB
subgraph "QR Printing Module"
Controllers["Controllers<br/>admin-print-templates.controller.ts<br/>admin-printer-devices.controller.ts<br/>admin-print-jobs.controller.ts"]
Service["QrPrintingService<br/>qr-printing.service.ts"]
Lifecycle["Print Job Lifecycle<br/>print-job-lifecycle.ts"]
Mapper["Response Mapper<br/>print-response.mapper.ts"]
ExportGen["Export Generator<br/>print-export.generator.ts"]
Guard["AdminGuard<br/>admin.guard.ts"]
end
Controllers --> Service
Service --> Lifecycle
Service --> Mapper
Service --> ExportGen
Controllers --> Guard
```

**Diagram sources**
- [qr-printing.module.ts:10-22](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L10-L22)
- [admin-print-templates.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L1-L47)
- [admin-printer-devices.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L1-L47)
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)
- [qr-printing.service.ts:28-716](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L28-L716)
- [print-job-lifecycle.ts:1-27](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L1-L27)
- [print-response.mapper.ts:1-64](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L64)
- [print-export.generator.ts:1-84](file://apps/api/src/modules/qr-printing/print-export.generator.ts#L1-L84)

**Section sources**
- [qr-printing.module.ts:10-22](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L10-L22)
- [admin-print-templates.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L1-L47)
- [admin-printer-devices.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L1-L47)
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)

## Core Components
- AdminPrintTemplatesController: Manages print template CRUD operations and archival.
- AdminPrinterDevicesController: Manages printer device CRUD operations and revocation.
- AdminPrintJobsController: Orchestrates print job lifecycle operations including creation, submission, approval, export, printing, activation, cancellation, voiding, and failure reporting.
- QrPrintingService: Implements business logic, validates preconditions, enforces status transitions, and manages audit logging.
- PrintJobLifecycle: Defines allowed status transitions for print jobs.
- PrintResponseMapper: Sanitizes responses to exclude sensitive QR data.
- PrintExportGenerator: Generates export artifacts (mock implementation included).

**Section sources**
- [admin-print-templates.controller.ts:9-46](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L9-L46)
- [admin-printer-devices.controller.ts:9-46](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L9-L46)
- [admin-print-jobs.controller.ts:9-88](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L9-L88)
- [qr-printing.service.ts:28-716](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L28-L716)
- [print-job-lifecycle.ts:3-26](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L3-L26)
- [print-response.mapper.ts:3-63](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L3-L63)
- [print-export.generator.ts:22-48](file://apps/api/src/modules/qr-printing/print-export.generator.ts#L22-L48)

## Architecture Overview
The QR printing administration follows a layered architecture:
- Controllers handle HTTP requests and delegate to the service.
- Service enforces business rules, validates inputs, orchestrates transactions, and updates related QR statuses.
- Lifecycle module defines state transitions.
- Mapper ensures sensitive QR data is excluded from responses.
- Export generator produces artifacts for export operations.

```mermaid
sequenceDiagram
participant Admin as "Administrator"
participant Controller as "AdminPrintJobsController"
participant Service as "QrPrintingService"
participant DB as "PrismaService"
participant Audit as "AuditLogger"
Admin->>Controller : "POST /v1/admin/print-jobs"
Controller->>Service : "createPrintJob(actorId, body)"
Service->>DB : "validate batch/template/device"
Service->>DB : "create print job and items"
DB-->>Service : "created job"
Service->>Audit : "append PRINT_JOB_CREATED"
Service-->>Controller : "print job details"
Controller-->>Admin : "201 Created"
```

**Diagram sources**
- [admin-print-jobs.controller.ts:12-18](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L12-L18)
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)

**Section sources**
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)
- [print-job-lifecycle.ts:3-26](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L3-L26)
- [print-response.mapper.ts:3-63](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L3-L63)

## Detailed Component Analysis

### Print Job Management Endpoints
Administrative endpoints for managing print jobs:

- POST /v1/admin/print-jobs
  - Purpose: Create a new print job from a QR batch using a selected template and optional printer device.
  - Authentication: Requires AdminGuard.
  - Request body fields:
    - qrBatchId (string, required)
    - templateId (string, required)
    - printerDeviceId (string, optional)
    - quantity (number, optional)
    - jobCode (string, optional)
    - metadataJson/metadata (object, optional)
  - Response: Print job object with items and export files.
  - Validation rules:
    - QR batch must exist and be in an acceptable state.
    - Template must be active and valid.
    - Printer device must be present and active (if specified).
    - Batch must contain eligible QR codes matching the requested quantity.
  - Notes: Creates one print job item per eligible QR code.

- GET /v1/admin/print-jobs
  - Purpose: List print jobs with pagination.
  - Query parameters:
    - page (number, default 1)
    - limit (number, default 20, max 100)
  - Response: Paginated envelope containing items.

- GET /v1/admin/print-jobs/:id
  - Purpose: Retrieve a specific print job with associated items and export files.

- POST /v1/admin/print-jobs/:id/submit
  - Purpose: Submit a DRAFT job to move it to SUBMITTED.

- POST /v1/admin/print-jobs/:id/approve
  - Purpose: Approve a SUBMITTED job to move it to APPROVED.

- POST /v1/admin/print-jobs/:id/export
  - Purpose: Export a job to generate an artifact (PDF manifest, CSV, JSON, PNG ZIP, SVG ZIP).
  - Request body:
    - format (enum: PDF_MANIFEST, CSV, JSON, PNG_ZIP, SVG_ZIP, optional)
  - Response: Updated job with export file metadata.

- POST /v1/admin/print-jobs/:id/mark-printing
  - Purpose: Mark a job as PRINTING and update batch status accordingly.

- POST /v1/admin/print-jobs/:id/mark-printed
  - Purpose: Mark a job as PRINTED; transitions linked QR codes to PRINTED and updates timestamps.

- POST /v1/admin/print-jobs/:id/fail
  - Purpose: Fail a job with a reason; updates batch status to FAILED.
  - Request body:
    - reason (string, optional)

- POST /v1/admin/print-jobs/:id/cancel
  - Purpose: Cancel a job; sets cancellation timestamp.

- POST /v1/admin/print-jobs/:id/void
  - Purpose: Void a job; transitions items and QR codes to VOIDED and updates batch status.

- POST /v1/admin/print-jobs/:id/activate
  - Purpose: Activate a job after printing; moves items and QR codes to ACTIVATED and sets activatedAt.

```mermaid
flowchart TD
Start(["Create Print Job"]) --> ValidateBatch["Validate QR Batch"]
ValidateBatch --> CheckTemplate["Check Template Active"]
CheckTemplate --> CheckDevice["Check Printer Device (if provided)"]
CheckDevice --> EligibleQRCodes["Ensure Eligible QR Codes Match Quantity"]
EligibleQRCodes --> CreateJob["Create Print Job and Items"]
CreateJob --> AuditCreated["Audit: PRINT_JOB_CREATED"]
AuditCreated --> End(["Return Job Details"])
```

**Diagram sources**
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)

**Section sources**
- [admin-print-jobs.controller.ts:12-87](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L12-L87)
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)
- [qr-printing.service.ts:363-583](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L363-L583)
- [print-job-lifecycle.ts:3-26](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L3-L26)
- [print-response.mapper.ts:23-59](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L23-L59)

### Print Template Administration Endpoints
Endpoints for managing print templates:

- POST /v1/admin/print-templates
  - Purpose: Create a new print template.
  - Request body fields:
    - code (string, required)
    - name (string, required)
    - description (string, optional)
    - widthMm (number, required > 0)
    - heightMm (number, required > 0)
    - dpi (number, required positive integer)
    - format (enum: PDF_MANIFEST, CSV, JSON, PNG_ZIP, SVG_ZIP, optional)
    - layoutJson (object, optional)
    - status (string, optional; defaults to ACTIVE)
  - Response: Created template object.

- GET /v1/admin/print-templates
  - Purpose: List templates with pagination.
  - Query parameters:
    - page (number, default 1)
    - limit (number, default 20, max 100)
  - Response: Paginated envelope.

- GET /v1/admin/print-templates/:id
  - Purpose: Retrieve a specific template.

- PATCH /v1/admin/print-templates/:id
  - Purpose: Update template fields (code, name, description, dimensions, dpi, format, layoutJson, status).
  - Request body: Partial fields to update.

- POST /v1/admin/print-templates/:id/archive
  - Purpose: Archive a template by setting status to ARCHIVED.

```mermaid
classDiagram
class PrintTemplate {
+string id
+string code
+string name
+string description
+number widthMm
+number heightMm
+number dpi
+string format
+object layoutJson
+string status
+datetime createdAt
+datetime updatedAt
}
```

**Diagram sources**
- [qr-printing.service.ts:35-134](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L35-L134)

**Section sources**
- [admin-print-templates.controller.ts:12-45](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L12-L45)
- [qr-printing.service.ts:35-134](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L35-L134)

### Printer Device Management Endpoints
Endpoints for managing printer devices:

- POST /v1/admin/printer-devices
  - Purpose: Register a new printer device.
  - Request body fields:
    - code (string, required)
    - name (string, required)
    - provider (string, optional)
    - model (string, optional)
    - status (enum: ACTIVE, REVOKED, optional; defaults to ACTIVE)
    - location (string, optional)
    - metadataJson/metadata (object, optional)
  - Response: Created device object.

- GET /v1/admin/printer-devices
  - Purpose: List devices with pagination.
  - Query parameters:
    - page (number, default 1)
    - limit (number, default 20, max 100)
  - Response: Paginated envelope.

- GET /v1/admin/printer-devices/:id
  - Purpose: Retrieve a specific device.

- PATCH /v1/admin/printer-devices/:id
  - Purpose: Update device fields (code, name, provider, model, status, location, metadata).
  - Request body: Partial fields to update.

- POST /v1/admin/printer-devices/:id/revoke
  - Purpose: Revoke a device by setting status to REVOKED.

```mermaid
classDiagram
class PrinterDevice {
+string id
+string code
+string name
+string provider
+string model
+string status
+string location
+object metadataJson
+datetime createdAt
+datetime updatedAt
}
```

**Diagram sources**
- [qr-printing.service.ts:136-227](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L136-L227)

**Section sources**
- [admin-printer-devices.controller.ts:12-45](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L12-L45)
- [qr-printing.service.ts:136-227](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L136-L227)

### Printing Workflow Oversight
The print job lifecycle defines allowed state transitions and administrative actions:

```mermaid
stateDiagram-v2
[*] --> DRAFT
DRAFT --> SUBMITTED : "submit"
SUBMITTED --> APPROVED : "approve"
SUBMITTED --> CANCELLED : "cancel"
APPROVED --> EXPORTING : "export"
APPROVED --> CANCELLED : "cancel"
EXPORTING --> EXPORTED : "export success"
EXPORTING --> FAILED : "export failure"
EXPORTED --> PRINTING : "mark printing"
PRINTING --> PRINTED : "mark printed"
PRINTING --> FAILED : "printing failure"
PRINTED --> ACTIVATION_PENDING : "activate"
PRINTED --> VOIDED : "void"
ACTIVATION_PENDING --> ACTIVATED : "activate success"
ACTIVATION_PENDING --> VOIDED : "void"
ACTIVATED --> [*]
FAILED --> [*]
CANCELLED --> [*]
VOIDED --> [*]
```

**Diagram sources**
- [print-job-lifecycle.ts:3-16](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L3-L16)

**Section sources**
- [print-job-lifecycle.ts:3-26](file://apps/api/src/modules/qr-printing/print-job-lifecycle.ts#L3-L26)
- [qr-printing-workflow.md:13-27](file://docs/qr-printing-workflow.md#L13-L27)

### Data Models and Schemas
- Print Job
  - Fields: id, jobCode, qrBatchId, productId, sellerId, templateId, printerDeviceId, status, quantity, requestedBy, approvedBy, approvedAt, exportedAt, printedAt, activatedAt, cancelledAt, failureReason, createdAt, updatedAt, items[], exportFiles[]
  - Notes: Items represent QR codes linked to the job; exportFiles represent generated artifacts.

- Print Job Item
  - Fields: id, printJobId, qrCodeId, publicCode, serialNo, status, printedAt, createdAt

- Print Export File
  - Fields: id, printJobId, format, storageKey, checksum, fileSize, generatedAt, generatedBy, createdAt

- Print Template
  - Fields: id, code, name, description, widthMm, heightMm, dpi, format, layoutJson, status, createdAt, updatedAt

- Printer Device
  - Fields: id, code, name, provider, model, status, location, metadataJson, createdAt, updatedAt

**Section sources**
- [print-response.mapper.ts:23-59](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L23-L59)
- [qr-printing.service.ts:35-134](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L35-L134)
- [qr-printing.service.ts:136-227](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L136-L227)

### Administrative Scenarios
- Scenario 1: Create and Export a Print Job
  - Steps:
    1. POST /v1/admin/print-jobs with qrBatchId, templateId, optional printerDeviceId.
    2. POST /v1/admin/print-jobs/:id/submit.
    3. POST /v1/admin/print-jobs/:id/approve.
    4. POST /v1/admin/print-jobs/:id/export with desired format.
  - Outcome: Job moves to EXPORTED with export file metadata.

- Scenario 2: Monitor and Complete Printing
  - Steps:
    1. POST /v1/admin/print-jobs/:id/mark-printing.
    2. POST /v1/admin/print-jobs/:id/mark-printed.
  - Outcome: Job moves to PRINTED; QR codes linked to items are marked PRINTED.

- Scenario 3: Activate Printed Jobs
  - Steps:
    1. POST /v1/admin/print-jobs/:id/activate.
  - Outcome: Job and items move to ACTIVATED; QR codes move to ACTIVATED with activatedAt timestamp.

- Scenario 4: Manage Templates
  - Steps:
    1. POST /v1/admin/print-templates to create.
    2. PATCH /v1/admin/print-templates/:id to update.
    3. POST /v1/admin/print-templates/:id/archive to archive.
  - Outcome: Template lifecycle managed with audit logging.

- Scenario 5: Manage Printer Devices
  - Steps:
    1. POST /v1/admin/printer-devices to register.
    2. PATCH /v1/admin/printer-devices/:id to update.
    3. POST /v1/admin/printer-devices/:id/revoke to revoke.
  - Outcome: Device lifecycle managed with audit logging.

**Section sources**
- [admin-print-jobs.controller.ts:12-87](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L12-L87)
- [qr-printing-workflow.md:15-27](file://docs/qr-printing-workflow.md#L15-L27)

## Dependency Analysis
The module exhibits clear separation of concerns:
- Controllers depend on QrPrintingService for business operations.
- Service depends on Prisma for persistence, AuditLogger for auditing, and PrintExportGenerator for export generation.
- Lifecycle module provides transition validation.
- Mapper ensures data sanitization.

```mermaid
graph LR
ControllerTemplates["AdminPrintTemplatesController"] --> Service["QrPrintingService"]
ControllerDevices["AdminPrinterDevicesController"] --> Service
ControllerJobs["AdminPrintJobsController"] --> Service
Service --> Prisma["PrismaService"]
Service --> Audit["AuditLogger"]
Service --> ExportGen["PrintExportGenerator"]
Service --> Lifecycle["PrintJobLifecycle"]
Service --> Mapper["PrintResponseMapper"]
```

**Diagram sources**
- [qr-printing.module.ts:10-22](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L10-L22)
- [admin-print-templates.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L1-L47)
- [admin-printer-devices.controller.ts:1-47](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L1-L47)
- [admin-print-jobs.controller.ts:1-89](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L1-L89)
- [qr-printing.service.ts:29-33](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L29-L33)

**Section sources**
- [qr-printing.module.ts:10-22](file://apps/api/src/modules/qr-printing/qr-printing.module.ts#L10-L22)
- [qr-printing.service.ts:29-33](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L29-L33)

## Performance Considerations
- Pagination: Default page size is 20 with a maximum of 100 items per page for list endpoints.
- Asynchronous operations: Bulk operations (e.g., creating print job items) are executed within transactions to maintain consistency.
- Export generation: The mock generator estimates file sizes based on format and item count; production implementations should optimize rendering and storage.
- Audit logging: Append-only audit entries are created for all state changes and administrative actions.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Invalid print job status transition: Ensure the job is in the expected state before invoking the operation (e.g., EXPORTING requires EXPORTED).
- Not found errors: Verify resource IDs for print jobs, templates, and devices exist.
- Business rule violations:
  - QR batch must be approved/generated and contain eligible QR codes matching the requested quantity.
  - Template must be active; printer device must be active if specified.
  - Export format must be one of the supported formats.
- Sanitized responses: Sensitive QR fields are excluded from responses to protect data privacy.

**Section sources**
- [qr-printing.service.ts:229-333](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L229-L333)
- [qr-printing.service.ts:585-685](file://apps/api/src/modules/qr-printing/qr-printing.service.ts#L585-L685)
- [print-response.mapper.ts:1-21](file://apps/api/src/modules/qr-printing/print-response.mapper.ts#L1-L21)

## Conclusion
The QR printing administration APIs provide a robust framework for managing print jobs, templates, and printer devices. Administrators can orchestrate the complete printing workflow from creation to activation while maintaining strict state controls and comprehensive audit logging. The modular design and clear data schemas facilitate reliable integration and operational oversight.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Endpoint Reference Summary
- Print Jobs
  - POST /v1/admin/print-jobs
  - GET /v1/admin/print-jobs
  - GET /v1/admin/print-jobs/:id
  - POST /v1/admin/print-jobs/:id/submit
  - POST /v1/admin/print-jobs/:id/approve
  - POST /v1/admin/print-jobs/:id/export
  - POST /v1/admin/print-jobs/:id/mark-printing
  - POST /v1/admin/print-jobs/:id/mark-printed
  - POST /v1/admin/print-jobs/:id/fail
  - POST /v1/admin/print-jobs/:id/cancel
  - POST /v1/admin/print-jobs/:id/void
  - POST /v1/admin/print-jobs/:id/activate

- Print Templates
  - POST /v1/admin/print-templates
  - GET /v1/admin/print-templates
  - GET /v1/admin/print-templates/:id
  - PATCH /v1/admin/print-templates/:id
  - POST /v1/admin/print-templates/:id/archive

- Printer Devices
  - POST /v1/admin/printer-devices
  - GET /v1/admin/printer-devices
  - GET /v1/admin/printer-devices/:id
  - PATCH /v1/admin/printer-devices/:id
  - POST /v1/admin/printer-devices/:id/revoke

**Section sources**
- [admin-print-jobs.controller.ts:12-87](file://apps/api/src/modules/qr-printing/admin-print-jobs.controller.ts#L12-L87)
- [admin-print-templates.controller.ts:12-45](file://apps/api/src/modules/qr-printing/admin-print-templates.controller.ts#L12-L45)
- [admin-printer-devices.controller.ts:12-45](file://apps/api/src/modules/qr-printing/admin-printer-devices.controller.ts#L12-L45)