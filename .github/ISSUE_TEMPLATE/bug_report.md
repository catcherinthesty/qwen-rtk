---
name: Bug Report
about: Report a bug in the RTK extension
title: '[Bug] '
labels: 'bug'
assignees: ''
---

## Bug Description

<!-- A clear and concise description of what the bug is. -->

## Steps To Reproduce

1. 
2. 
3. 

## Expected Behavior

<!-- What did you expect to happen? -->

## Actual Behavior

<!-- What actually happened? -->

## Environment

- **OS:** <!-- e.g., Ubuntu 24.04, macOS 15, Windows 11 -->
- **RTK version:** <!-- `rtk --version` -->
- **Qwen Code version:** <!-- e.g., 1.0.0 -->
- **Extension version:** <!-- e.g., 1.0.0 -->

## Hook Output

<!-- If applicable, paste the output of running the hook manually: -->
```bash
echo '{"tool_name":"RunCommand","tool_input":{"command":"git status"}}' | \
  node ~/.qwen/extensions/rtk/hooks/pretooluse-rtk.cjs
```

## Additional Context

<!-- Add any other context about the problem here. -->
