# workflow-concurrency-limits Specification

## Purpose
Bound how many vector maintenance Workflow instances run at once, so bursts of saves and stars queue instead of exhausting a shared Worker isolate's memory.

## Requirements

### Requirement: Vector maintenance runs a bounded number of instances at once

The vector maintenance Workflow binding in each private environment configuration SHALL declare a concurrency limit of ten instances. Instances created above the limit SHALL wait in the platform queue and start as running instances finish or begin waiting; they MUST NOT be rejected or dropped because of the limit.

#### Scenario: A burst of article events arrives
- **WHEN** more than ten vector maintenance instances are created while ten are running
- **THEN** at most ten run at the same time
- **AND** the remaining instances start later without being rejected

#### Scenario: An instance sleeps or waits to retry
- **WHEN** a running instance moves to the platform's `waiting` state
- **THEN** it stops holding a concurrency slot and a queued instance can start

### Requirement: The concurrency limit is published only by the defining Worker

The deployment SHALL publish a Workflow's concurrency limit only in the configuration of the Worker that defines the Workflow class. Configuration for a Worker that binds another Worker's Workflow SHALL omit the concurrency setting, so publication is not rejected.

#### Scenario: AI binds Core's Workflows
- **WHEN** the deployment generates AI's configuration from a private configuration that declares a concurrency limit
- **THEN** AI's Workflow bindings reference Core's script and carry no concurrency setting
- **AND** Core's vector maintenance binding keeps the declared limit

### Requirement: A malformed concurrency limit fails before deployment

Configuration validation SHALL reject a Workflow concurrency setting that is not a table containing only `limit` as a positive integer, before any remote operation.

#### Scenario: An operator writes an invalid limit
- **WHEN** a Workflow row declares a zero, fractional or string limit, an extra key, or a non-table value
- **THEN** configuration loading fails with an error naming the Workflow, and no remote operation starts
