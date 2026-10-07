import { Component, type ReactNode } from "react";
import Icon from "./Icon";

export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="surface empty-state" role="alert">
      <Icon name="info" size={32}/>
      <h2>This view couldn’t be displayed.</h2>
      <p>Reload the workspace to try again. Your saved observations and URL filters are preserved.</p>
      <button className="button button-dark" onClick={() => window.location.reload()}>Reload workspace</button>
    </div>;
  }
}
