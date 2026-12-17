# workflow-instance-retention Specification

## Purpose
Bound how long finished Workflow instances keep their state, so platform storage only covers the window operators and dispatch checks actually use.

## Requirements

### Requirement: Finished Workflow instances keep state for a bounded window

Every API Workflow binding in each private environment configuration SHALL declare a default retention of one day for instances that complete or are terminated, and three days for instances that end in an error. The window SHALL cover the dispatch checks that read an instance by its fixed ID shortly after creation. Workflow code MUST NOT delete its own instances.

#### Scenario: A Workflow instance completes
- **WHEN** an instance created after the configuration was deployed completes
- **THEN** its status and step outputs stay readable for one day and are then removed by the platform

#### Scenario: A Workflow instance errors
- **WHEN** an instance ends in an error
- **THEN** its status, error and step outputs stay readable for three days for diagnosis

#### Scenario: A dispatch check reads a fixed-ID instance
- **WHEN** Fork or RSS dispatch reads the status of an instance it just tried to create
- **THEN** the instance is still retained and the check behaves as before

### Requirement: Retention is published only by the defining Worker

The deployment SHALL publish a Workflow's retention only in the configuration of the Worker that defines the Workflow class. Configuration for a Worker that binds another Worker's Workflow SHALL omit the retention setting, so publication is not rejected.

#### Scenario: AI binds Core's Workflows
- **WHEN** the deployment generates AI's configuration from a private configuration that declares retention
- **THEN** AI's Workflow bindings reference Core's script and carry no retention setting
- **AND** Core's Workflow bindings keep the declared retention
