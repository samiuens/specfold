{
  description = "Specfold kit development shell";

  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs =
    { nixpkgs, ... }:
    let
      forAllSystems = nixpkgs.lib.genAttrs [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
    in
    {
      devShells = forAllSystems (
        system:
        let
          pkgs = nixpkgs.legacyPackages.${system};
        in
        {
          # Node matches CI (.github/workflows); TypeScript, Biome and OpenSpec come from npm.
          default = pkgs.mkShellNoCC {
            packages = [
              pkgs.nodejs_22
              pkgs.git
              pkgs.gh
            ];
          };
        }
      );
    };
}
