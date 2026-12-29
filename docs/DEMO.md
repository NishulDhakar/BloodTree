# BloodTree launch demo

Record a 25-second desktop walkthrough using the public Blood repository at tag `v0.0.26`. Its `git.object` and `git.pack` namespaces reference each other.

```sh
git clone --depth 1 --branch v0.0.26 https://github.com/anomalyco/blood.git blood-demo
bloodtree ./blood-demo
```

| Time | Capture |
| --- | --- |
| 0–5 s | Run the command in the terminal and leave the file and edge totals visible for a beat. |
| 5–10 s | Open `bloodtree-report.html`. Show the repository statistics and the directory-level graph. |
| 10–16 s | Select a directory node and choose **Explore files**. Select a file and show its **Imports** and **Imported by** lists. |
| 16–22 s | Click **Directories** to reset the scope, then **Cycles** and **Files**. Click `object.blood` and show the links to and from `pack.blood`. |
| 22–25 s | Hold on the highlighted cycle and show the tagline, “Visualize your entire codebase with one command.” |

## Suggested post

I built a codebase visualization engine in Blood, a new programming language. One command turns your entire repository into an interactive dependency graph.

`bloodtree .` maps files, imports, and circular dependencies into a report you can open offline.

## Browser walkthrough

Use [the browser screenshot](browser.png) as the poster frame. Show the included cycle sample, select a file to compare imports and importers, then open the Blood source folder and show directory view. Finish by switching on **Cycles** and selecting a file in the cycle.

### Browser launch copy

BloodTree maps your codebase in the browser. Open a folder to explore files, imports, and circular dependencies. The analysis engine is written in Blood and runs as WebAssembly on your device. Try the built-in sample or bring your own repository.
