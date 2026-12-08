import osmnx as ox
import networkx as nx

location = "Pinang, Tangerang, Banten, Indonesia"

print("Downloading road network...")

G = ox.graph.graph_from_address(
    location,
    dist=5000,
    network_type="walk"
)

print("Total nodes:", G.number_of_nodes())
print("Total edges:", G.number_of_edges())

ox.io.save_graphml(G, "pinang_roads.graphml")

nodes, edges = ox.convert.graph_to_gdfs(G)

nodes.to_file("road_nodes.geojson", driver="GeoJSON")
edges.to_file("road_edges.geojson", driver="GeoJSON")

print("Download completed!")

ox.plot_graph(G)