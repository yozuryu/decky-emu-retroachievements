import { Component, type ReactNode } from "react";

interface SlotProps {
  /** Steam's component that this is added to. */
  owner: Component;
  /** Where the owner is kept while this is on screen, so that it can be drawn again without us. */
  owners: Set<Component>;
  onCrash(error: unknown): void;
  /** What was there before. It is shown again if the content crashes. */
  fallback?: ReactNode;
  children: ReactNode;
}

/** Holds what the plugin adds to a component of Steam, so that a crash in it does not take Steam's page along. */
export class Slot extends Component<SlotProps, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onCrash(error);
  }

  componentDidMount() {
    this.props.owners.add(this.props.owner);
  }

  componentWillUnmount() {
    this.props.owners.delete(this.props.owner);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
