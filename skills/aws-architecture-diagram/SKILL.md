---
name: aws-architecture-diagram
description: Draw an AWS architecture diagram as a self-contained SVG using the official AWS Architecture Icons, from a description, a CDK app or a CloudFormation template.
---

# AWS architecture diagram

Draws one architecture diagram as a hand-placed, self-contained SVG. The icons are the
official AWS Architecture Icons, downloaded from AWS when the skill runs and embedded
unmodified. The layout rules combine AWS's own diagram conventions (group borders, icon
and label placement) with the editorial discipline of Cathryn Lavery's `diagram-design`
skill (4px grid, orthogonal edges, a density budget, a remove test before output).

Use it when someone asks for an AWS architecture diagram, a diagram of a CDK app or
stack, or a deployment or request-flow picture of something that runs on AWS. For a
diagram with no AWS services in it, use a general diagram skill instead.

## Icon terms and the local copy

- AWS permits customers and partners to use the icons to create architecture diagrams,
  and to put them in whitepapers, presentations, data sheets and posters
  (https://aws.amazon.com/architecture/icons/). An icon embedded in a diagram is that use.
- AWS does not grant a right to redistribute the icon set: the package has no licence
  file. So this skill ships no icons, and neither may anything built from it. Never
  commit the zip or the extracted folders to a repository, publish them in a package, or
  copy them into a skill or plugin folder.
- The icons are therefore a local copy on the machine that draws the diagram, downloaded
  from AWS once and reused offline after that. The helper looks in this order:
  1. `AWS_ICONS_DIR`: a folder holding an unzipped package, anywhere on disk.
  2. The cache `~/.cache/aws-architecture-icons/<release>/`, filled by `fetch`.
  `fetch` downloads only when there is no local copy; `fetch --update` checks AWS for a
  newer release. `AWS_ICONS_ZIP=/path/to.zip fetch` unpacks a zip the person downloaded
  by hand, for machines that cannot reach AWS.
- Never alter an icon: no recolouring, cropping, rotating, flipping, skewing, outlining
  or redrawing. Scale uniformly only. Never draw a look-alike when an icon is missing;
  use the closest official icon or the service's category icon and say so.
- Don't imply AWS endorsement, and don't use the icons as a logo for a non-AWS product.

## Workflow

1. **Get the facts.** Read the source before drawing; never invent a service.
   - Description from the person: list the services and flows they named, and ask only
     if a flow's direction is unknown.
   - CDK app: read the stage and stack files, or run the repo's synth and read
     `cdk.out/*.template.json` with `jq '[.Resources[].Type] | group_by(.) | map({t: .[0], n: length})'`.
   - CloudFormation template: the same `jq` query.
2. **Decide the story.** One diagram answers one question: the request path, the data
   flow, the deploy path, or the network layout. Write that question as the `<desc>`.
3. **Reduce.** Apply the density budget and the remove test below. Collapse plumbing
   (see "From CloudFormation to nodes").
4. **Find icons** in the local copy: `node aws-icons.mjs fetch` (a no-op when a copy
   exists), then `node aws-icons.mjs find <term>` for each service to get exact names.
5. **Lay out on paper first.** Assign every node a column and a row, then turn them into
   coordinates on the 4px grid. Write the source SVG with `<aws-icon>` placeholders.
6. **Embed and lint**: `node aws-icons.mjs embed diagram.src.svg diagram.svg`. Fix every
   problem it reports, including an edge that passes through an icon or a node's label.
7. **Look at it.** `node aws-icons.mjs png diagram.svg diagram.png`, open the PNG, and
   run the review checklist. Fix and repeat until it passes.
8. **Deliver** `diagram.svg` (and the PNG if a raster is wanted). Keep `diagram.src.svg`
   beside it when the diagram lives in a repo, so later edits stay small; the source
   holds no icon data. Say which icon release was used and list anything left out.
9. **draw.io, when asked** (or when the person will keep editing the diagram by hand):
   `node aws-icons.mjs drawio diagram.src.svg diagram.drawio`. It converts the source
   SVG, so run it after `embed` passes. The file opens in draw.io and diagrams.net with
   the same layout: each icon is an image shape holding the untouched official icon, each
   name and sublabel moves with its icon, and each edge is a connector bound to the icons
   at both ends. Like the SVG, it holds icon data, so it never goes in a repository.

The helper is `scripts/aws-icons.mjs` beside this file; the skill ships as its whole
folder, so it is there. It needs Node 22+ and `unzip`; `png` needs Playwright; `drawio`
needs nothing else. The first `fetch` needs `aws.amazon.com` and
`d1.awsstatic.com`; if they are blocked, say so and ask for them to be allowed, or use
`AWS_ICONS_DIR` or `AWS_ICONS_ZIP`.

## Source format

Plain SVG, plus one placeholder element the helper replaces with an `<image>` holding
the untouched icon as a data URI:

```svg
<aws-icon name="Arch_AWS-Lambda_48" x="576" y="320" size="48"/>
```

Skeleton, in drawing order:

```svg
<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="0 0 960 640" width="960" height="640"
     font-family="system-ui, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif">
  <title>…</title>
  <desc>One or two sentences that tell the whole flow.</desc>
  <defs>
    <marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M1 1 L7 4 L1 7" fill="none" stroke="#232F3E" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
    <style>
      .title { font-size: 20px; font-weight: 600; fill: #232F3E; }
      .eyebrow { font-size: 10px; letter-spacing: 0.08em; fill: #5F6B7A; }
      .name { font-size: 12px; font-weight: 600; fill: #232F3E; text-anchor: middle; }
      .sub, .elabel { font-size: 10px; fill: #5F6B7A; text-anchor: middle; }
      .group { font-size: 12px; fill: #232F3E; }
      .legend { font-size: 10px; fill: #5F6B7A; }
      .edge { fill: none; stroke: #232F3E; stroke-width: 1.2; marker-end: url(#arrow); }
      .async { stroke-dasharray: 5 4; }
    </style>
  </defs>
  <rect width="960" height="640" fill="#FFFFFF"/>
  <!-- 1 title  2 groups, outermost first  3 edges  4 edge labels on masks  5 nodes  6 legend -->
</svg>
```

A group is a rect, its icon flush in the top-left corner, and its label to the right:

```svg
<rect x="504" y="136" width="384" height="408" fill="none" stroke="#00A4A6" stroke-dasharray="3 3"/>
<aws-icon name="Region_32" x="504" y="136" size="32"/>
<text class="group" x="544" y="156">us-west-2</text>
```

A node is an icon, its name centred 20px under the icon, and an optional sublabel 14px
under that:

```svg
<aws-icon name="Arch_AWS-Lambda_48" x="576" y="320" size="48"/>
<text class="name" x="600" y="388">AWS Lambda</text>
<text class="sub" x="600" y="402">analytics collector</text>
```

An edge runs centre-line to centre-line, stopping 4px short of each icon, with 8px
rounded elbows:

```svg
<path class="edge" d="M424 216 H464 Q472 216 472 224 V336 Q472 344 480 344 H572"/>
```

The legend sits in the bottom strip, one entry per line style used: a 32px sample drawn
with the edge's own classes, then its words 8px to the right. With numbered callouts, the
steps follow on the same strip or under the diagram.

```svg
<path class="edge" d="M40 612 H72"/>
<text class="legend" x="80" y="616">request path</text>
<path class="edge async" d="M168 612 H200"/>
<text class="legend" x="208" y="616">deploy path</text>
```

## Layout rules

**Canvas and grid**

- Canvas 960×640 by default; 960×720 when three rows and two nested groups don't fit;
  1280×720 for a slide. 40px outer margin. Title block in the
  top 72px, legend strip in the bottom 56px.
- Every x, y, width and height of an icon, a group or an edge is a multiple of 4. Text
  baselines are exempt.
- Columns sit 144 to 184px apart, rows 128 to 144px apart. One spacing per diagram.
- One flow direction: left to right for request and data flow. Actors and anything not
  on AWS stay outside the AWS Cloud group, on the left.

**Icons and labels**

- Service icons at 48px (64px on a slide). Group icons at 32px. Resource icons
  (`Res_…`) at 48px, used only when the diagram is about one service's parts.
- Non-AWS actors use the general resource icons: `Res_Users_48_Light`,
  `Res_Client_48_Light`, `Res_Internet_48_Light`, `Res_Git-Repository_48_Light` (also
  for a CI source such as GitHub Actions). Never a coloured service tile for them.
- Name line: the official service name with its "AWS" or "Amazon" prefix, one line.
  S3 is "Amazon S3", IAM is "AWS IAM".
- Sublabel: what this instance does in this system, at most three words ("static site",
  "deploy role"). Never a logical ID or an ARN. A mechanism of a flow (OIDC, OAC, a
  path) belongs on that edge, not in a sublabel.
- Words come from the request or the code. Don't add qualifiers nobody gave ("browser",
  "synchronous", "control plane").
- System font stack only. Two weights, three sizes (20 title, 12 names, 10 the rest).

**Groups**

Border 1px, no fill, square corners, icon flush in the top-left corner. Nest with at
least 24px between a group border and anything inside it, and 40px of clear space under
the group icon before the first node.

| Group | Icon | Border | Style |
| --- | --- | --- | --- |
| AWS Cloud | `AWS-Cloud-logo_32` | `#232F3E` | solid |
| AWS account | `AWS-Account_32` | `#E7157B` | solid |
| Region | `Region_32` | `#00A4A6` | dashed `3 3` |
| Availability Zone | none, centred label | `#00A4A6` | dashed `6 4` |
| VPC | `Virtual-private-cloud-VPC_32` | `#8C4FFF` | solid |
| Public subnet | `Public-subnet_32` | `#7AA116` | solid |
| Private subnet | `Private-subnet_32` | `#00A4A6` | solid |
| Security group | none | `#DD344C` | solid |
| Auto Scaling group | `Auto-Scaling-group_32` | `#ED7100` | dashed `6 4` |
| Amazon EKS cluster | the service icon, at 32 | `#ED7100` | dashed `6 4` |
| Corporate data center | `Corporate-data-center_32` | `#7D8998` | solid |
| Generic group (a stack, a tier) | none | `#7D8998` | dashed `6 4` |

- Draw only the groups that carry meaning for the story. AWS Cloud always; Region when
  one is named or more than one is involved; VPC and subnets only when resources live in
  them. Global services (CloudFront, Route 53, IAM, WAF for CloudFront) sit inside AWS
  Cloud but outside any Region. AWS CloudFormation on a deploy path sits in the Region
  its stacks deploy to. Managed services with no VPC attachment stay out of the VPC box.
- Size each group to its contents plus the 24px padding: no empty column or row inside.
- At most three levels of nesting. Deeper than that is a second diagram.

**Workloads on a platform**

A service icon stands for the service, not for what runs on it. For workloads on
Amazon EKS, draw one group for the cluster with the service icon in its corner, and
give each workload inside its own icon and its own name. Never use the Amazon EKS
service icon for a workload: it means the cluster.

- Cluster group: `<aws-icon name="Arch_Amazon-Elastic-Kubernetes-Service_48" size="32"/>`
  flush in the corner, label "Amazon EKS cluster".
- Workloads: the Kubernetes project's icons, which `fetch` downloads from
  `kubernetes/community` beside the AWS set. `find K8s_` lists them. Draw them at 48.
  If the list is empty, `raw.githubusercontent.com` is blocked: say so and ask for it
  to be allowed, then run `fetch` again. Don't fall back to the EKS icon.

| Workload | Icon |
| --- | --- |
| An app (Deployment, Rollout) | `K8s_deploy` |
| A stateful app | `K8s_sts` |
| A DaemonSet, a Job, a CronJob | `K8s_ds`, `K8s_job`, `K8s_cronjob` |
| An ingress gateway or Ingress | `K8s_ing` |
| A Service drawn on its own | `K8s_svc` |

- Name line: the workload's own name (`orders-api`), not "Amazon EKS". Several
  workloads that act as one are one node with the names in the sublabel.

**Edges**

- Orthogonal only: horizontal and vertical segments with 8px rounded elbows. A straight
  line only when both ends share an axis. No diagonals, no curves.
- Ink `#232F3E`, 1.2px, open arrowhead. Solid for synchronous request flow; dashed
  `5 4` for async, deploy or control-plane flow. Explain both in the legend when both
  appear, in the request's words ("request path", "deploy path"), with each sample
  drawn exactly as its edges are, arrowhead included.
- One arrowhead per edge. Two directions are two edges, or one edge named for the initiator.
- Edges are drawn before nodes and never pass behind a node or a label. Parallel edges
  stay 16px apart. Two edges leaving one icon leave from different points on its side.
- Avoid crossings; if one is unavoidable, move a node before accepting it.
- Label an edge when the request or the code names its mechanism or verb (`/api/*`,
  `OAC`, `OIDC`, `writes`). Short, at most 14 characters. A label sits 8px above a
  horizontal segment on a paper-coloured mask rect, never on a group border: on an edge
  that crosses a border, put it on the longer side. When more than five edges need words, switch to numbered
  step callouts: a 16px `#232F3E` circle with a white 10px numeral beside the edge, and
  the steps listed under the diagram or in the surrounding text.

**Colour**

- The icons and group borders are the only colour. Everything else is ink `#232F3E`,
  muted `#5F6B7A` and paper `#FFFFFF`. No tinted node boxes, no gradients, no shadows,
  no accent hue invented for emphasis. Emphasis comes from position: the main path is
  the top row, straight and unbroken.
- Dark output: paper `#161616`, ink `#E6E6E6`, muted `#9A9A9A`, and the `_Dark`
  variants of group and general icons (`AWS-Cloud-logo_32_Dark`, `Res_…_48_Dark`).
  Service icons are the same on both.
- House theme: when the diagram is for a site or deck with its own palette, read its
  stylesheet and take only paper, ink, muted and the font stack from it. Group border
  colours and icons never change.

## Density budget and remove test

- Target 6 to 9 service nodes, hard cap 12. At most 14 edges, 3 nesting levels, 2 line styles.
- Over the cap: split into an overview and one detail diagram per zone. Say so.
- Before drawing, try to remove each node and edge:
  - A node nobody would ask about is plumbing. Remove it.
  - Two nodes that always act together are one node with a sublabel.
  - An edge whose meaning the layout already shows (containment, adjacency) goes.
  - A label that repeats the icon's name goes.
- If a table or two sentences would answer the question, say so instead of drawing.

## From CloudFormation to nodes

Draw services, not resources. Collapse by default:

| In the template | In the diagram |
| --- | --- |
| `AWS::IAM::Role`, `Policy`, `ManagedPolicy` | Omit, unless the story is access (a deploy role, cross-account trust) |
| `AWS::Logs::LogGroup`, `AWS::CDK::Metadata`, `Custom::*`, bucket policies, `AWS::Lambda::Permission`, `Version`, `Alias` | Omit |
| `AWS::KMS::Key`, `AWS::SSM::Parameter`, `AWS::SecretsManager::Secret` | Omit, unless the story is secrets or encryption |
| Several Lambdas behind one API | One "AWS Lambda" node, sublabel "N handlers" |
| `AWS::ApiGatewayV2::*`, `AWS::ApiGateway::*` | One "Amazon API Gateway" node |
| `AWS::CloudFront::Distribution` + OAC + functions | One "Amazon CloudFront" node |
| `AWS::Cognito::UserPool` + clients + domain | One "Amazon Cognito" node |
| `AWS::DynamoDB::Table` / `GlobalTable`, each | One node per table that the story distinguishes, else one |
| `AWS::S3::Bucket`, each | One node per role (site, uploads, logs); omit log and asset buckets |
| `AWS::CertificateManager::Certificate`, `AWS::Route53::RecordSet` | One node each only for a DNS or TLS story |
| `AWS::WAFv2::WebACL` | "AWS WAF", in front of what it protects |
| A CDK pipeline (GitHub Actions or CodePipeline) | A separate deploy-path row: source, role, AWS CloudFormation |

Edges come from the code, not from guesswork: event source mappings, integrations,
origins, environment variables that carry a table or bucket name, and grants
(`grantReadWriteData`, `grantInvoke`). Direction follows who initiates the call.

Icon names follow the package: `Arch_<Service-Name>_48` for services (for example
`Arch_Amazon-Simple-Storage-Service_48`, `Arch_AWS-Identity-and-Access-Management_48`,
`Arch_Amazon-API-Gateway_48`). Always confirm with `find`; names change between releases.

## With Lede

Lede (`.lede`, compiled by `lede build`) draws flow diagrams itself and knows nothing about
AWS. This skill's pack file, `aws.pack.json` beside this file, teaches it the AWS names:
which icon a kind such as `aws-lambda` means and how each AWS boundary is drawn.

- **Lede is optional.** Everything above works without it. Use this section only when
  `lede` is installed and the person wants a Lede page; otherwise draw the SVG.
- **Choosing:** use Lede lines when the diagram sits on a Lede page and automatic layout
  is good enough. Draw the SVG by hand with this skill when it goes in a README, a deck
  or a doc, or when the layout must be exact.
- **If `lede build --help` lists `--pack`:** write the diagram as Lede lines, following
  `reference/lede.md` (the node kinds, the group kinds, an example), and build with the
  pack and the local icons:
  `lede build page.lede --pack aws.pack.json --icons "$(node aws-icons.mjs fetch)"`.
  Run `lede check` with the same two options and fix every `diagram-icon` warning.
  The density budget, naming, edge-label and collapse rules above still apply; Lede does
  the layout. For the legend, end the diagram with
  `NAME: legend solid="request path" dashed="deploy path"` (the request's words); if
  `lede check` warns `diagram-option` on it, that Lede is too old, so drop the line and
  say in the prose what solid and dashed mean. Look at
  it with `node aws-icons.mjs png page.html page.png`. The grid, `<desc>` and `embed`
  lines of the review checklist are for the hand-drawn SVG only.
- **Otherwise:** draw the SVG with this skill and place it with an `image` line. The Lede
  CLI inlines a local file as a data URI, so the page stays one file:
  `image diagram.svg "Alt text that tells the flow" caption="…"`.
- A compiled page holds the icons it uses, which is the permitted use. The `.lede`
  source, the pack and the repository hold none.

## Review checklist

Look at the rendered PNG, not the source, and check each line:

- The `<desc>` sentence can be read off the picture, left to right.
- Every service in the picture exists in the source material; nothing invented.
- Node and edge counts are inside the budget; the remove test was applied.
- Nothing overlaps: no label on a border, no edge behind a label or an icon, no label
  clipped by the canvas. Longest labels checked first.
- Rows and columns line up; spacing is even; the main path is straight.
- Every edge has one arrowhead that touches neither icon; line styles match the legend;
  the legend lists only styles that appear.
- Group icons sit flush in their corners; global services are outside the Region.
- Icons are unmodified, at 48 or 64, with official names underneath.
- `embed` passed: `role="img"`, `<title>`, `<desc>`, grid, no transforms, no filters.
- No account IDs, ARNs, client names or secrets in any label, unless the person asked.

## Don't

- Don't use Mermaid, Graphviz or any auto-layout for the final picture.
- Don't draw boxes around single icons, add drop shadows, or tint the canvas.
- Don't mix icon sizes among service nodes, or mix service and resource icons for the same thing.
- Don't commit the icon package or the Kubernetes icons, and don't fetch icons from third-party mirrors.
- Don't label a node with a logical ID, or draw one node per CloudFormation resource.

